# Otto Group / Haldensleben: dated confirmation review

Task: `WH-20261217-OTTO-HALDENSLEBEN`. Reviewed: 17 December 2026.

## Existing identity and scope

Update only `OR-C-OTTO-GROUP-HALDENSLEBEN-STRETCH`, linked to `OR-M-BD-STRETCH`. The case remains in Other Robots, with the existing `operation`, `supervised_autonomy` and operator attribution. No new case, model, relationship, schema field or deployment phase is introduced.

## Evidence

- [Otto Group's 10 September 2024 report](https://www.ottogroup.com/en/stories/story/europe-premiere-otto-group-deploys-unloading-robot-stretch.php) documents the historical pilot.
- [Otto Group's 19 September 2025 report](https://www.ottogroup.com/en/stories/story/new-colleagues-made-of-steel-and-intelligence-how-stretch-is-injecting-fresh-momentum-into-otto-group-logistics.php) documents the later expansion and human exception handling. Its existing source object and description are preserved, with the description explicitly dated as public history.
- **Otto Group, direct confirmation to Integrarobot, 17 December 2026; cited with permission.** This is an organisation-attributed, non-public source, not an independent audit. The authorised summary states use at Haldensleben since 2024; three robots working in parallel, assisting staff on every regular shift and unloading ocean freight containers; and the organisation's statement that they can handle standard inbound cartons.

The non-public citation is explicit in the visible description. It has no public URL. The two linked articles support only their historical claims and are not presented as the provenance of the new confirmation. No correspondence, person names, addresses, private links or source receipts are included.

## Preserved limits

Three in parallel is not fleet total and is not added to the three additional robots reported in 2025. Use since 2024 does not date the transition to regular operation. Human supervision and intervention frequency are not inferred. The historical 550 packages/h figure is not established as per-robot throughput or a current measured result. The revised reported date is the report date, not the operation start date.

## Native reconciliation and validation

Codex wrote four native values and performed a fresh native readback: report date, description, sources and limitations. Exact readback differences: zero. All other values across the six Other Robots tabs and the affected cell metadata were preserved. One matching case ID remains. Public counts remain 7 families, 200 models, 26 cases, 53 providers, 105 links and 4 scenarios.

The public snapshot is exported from that fresh native readback. Its source hash is checked by the existing exporter and portable contract. The derived robot-scope snapshot and Deployments pages are regenerated from the same Atlas, as required by the existing CI guard; their case identities and counts do not change. Generated case pages show the dated attribution, both historical public sources and the limits; the compact Stretch model card and Deployments: Other robots entry link to the same case. The real HTTP/MCP public-atlas tests exercise the validated snapshot path. Local browser journeys pass at 390 and 1440 px, with and without JavaScript, and screenshots were inspected. Production re-reading remains a separate release check.

## Release boundary

Normal PR review, CI and release approvals apply. No D1 read or import, Worker deployment, email, other held release or PR 911 change is part of this update. Do not mark the new confirmation publicly verified until the merged Pages release and the live case and MCP atlas have been read back. The global search work held in PR 911 is independent.
