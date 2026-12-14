# Arvato Louisville: case review, publication held

The operator reported its first two Stretch robots at the Louisville campus in October 2024. The master now records one case, linked to the existing model, with the separate December 2026 organisational clarification on human checks and carton repositioning. It is an internal record while publication is deferred.

## Identity and stage

- Case: `OR-C-ARVATO-LOUISVILLE-STRETCH`.
- Existing model: [`OR-M-BD-STRETCH`](https://whyhumanoid.com/other-robots/models/bd-stretch/). No new model or company.
- Intended surface: Other Robots → Cases; no humanoid count or coexistence claim.
- Operator: Arvato. Site: Louisville campus, Kentucky, United States; no street address.
- Task: loose-carton unloading from containers (`manipulate`), logistics.
- Factual stage: operation reported by the operator on 29 October 2024. This is the report date, not the commissioning date.
- Master review state: `internal`. The existing exporter excludes it. This PR changes no public data, generated pages, API, MCP, Worker or D1 state.

## Proposed case text

Arvato reported on 29 October 2024 that its first two Boston Dynamics Stretch robots had been deployed at its logistics campus in Louisville to unload loose-loaded cartons of varying sizes from containers. Its public case study describes a person positioning the robot inside a truck. In a separate organisational clarification dated 14 December 2026, Arvato says its team carries out quality checks and occasionally repositions individual cartons on the conveyor before scanning.

Operator-reported case, not independently measured. The report date is not an exact commissioning date; two units were reported in 2024, not a current inventory. The wider ten-unit agreement does not establish ten robots at Louisville. The quality-check and carton-repositioning detail is the separately authorised 2026 organisational paraphrase, not a claim sourced to the public case page. Intervention frequency, sustained average throughput, quantified improvement, exact address and unattended operation are not established. Palletising and internal transport by other equipment are not Stretch results. No humanoid coexistence is reported.

## Sources and attribution

- [Successful implementation of first Boston Dynamics robots](https://arvato.com/about/insights/successful-implementation-of-first-boston-dynamics-robots): Operator reports first two Stretch robots deployed at the Louisville campus for loose-carton unloading; not an exact commissioning date or current inventory.
- [Taking the next step in our automation strategy with Stretch](https://arvato.com/success-stories/partner-boston-dynamics): Public operator case describes a person positioning the robot in a truck. The separately attributed 2026-12-14 quality-check and carton-repositioning clarification is not published at this URL.
- [We cooperate with Boston Dynamics](https://arvato.com/about/insights/we-cooperate-with-boston-dynamics): Ten units agreed for a broader rollout; the first two were planned for Louisville. The agreement is not a Louisville installed fleet or current inventory.

The 14 December 2026 organisational paraphrase is explicitly authorised and attributed to Arvato. It covers quality checks and occasional repositioning of individual cartons before scanning only. It is kept separate from the public case-study URL; there is no invented public source URL, correspondence, personal contact or direct quotation in this review. A scoped provenance note is retained on the native description cell. The qualitative wording does not establish an intervention rate.

No throughput figure is proposed. The operator's separate upper-rate statement and Boston Dynamics' global figures are not case averages or measured improvements. Palletising and transport by other equipment remain separate.

## Native write and readback

The current user instruction authorises the native write followed by a review PR; D1 and publication are deferred. The immutable write plan and private payload were frozen and validated before the native batch. The plan was not merged first. Only the new case row, its source/hold notes, exact model hyperlink, row height and the existing table's range were changed. No old rows, column widths, option lists, frozen panes or source text were replaced.

`WP-20261214-arvato-louisville-stretch` wrote the new row after fresh header, vacancy, identity and model checks. Both native CellData and an independent plain-value read agree on all 19 cells: 17 nonempty values, two unknowns left blank, zero differences. The 25 prior cases and 154 checked model cells are unchanged. The native table covers A1:S27 and the exact model hyperlink was reread. The Google-rendered Sheet was checked at 100% in the hidden browser; complete source JSON was checked through native CellData.

A fresh six-tab native export produces exactly the existing public snapshot: 25 cases and the same content hash. An isolated in-memory review simulation promotes this one record and passes the existing validator with 26 cases, while preserving all old cases and every other collection. That simulation did not write public files or change the native gate.

## Release boundary

This is a review PR. Do not merge it as a content release, change the internal gate, publish Pages, deploy a Worker or run a D1 operation under this request. A later authorised release must reread the same case by ID, resolve any review comments, promote its native gate with a separate scoped plan, export from the fresh master and verify the resulting case and reciprocal model link through the normal review flow. The original model and case identity must be reused.

The weekly state retains this plan as written with a publication hold. Existing handoffs, newsletter states and unrelated assignments are preserved.
