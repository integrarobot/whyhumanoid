# Robot joint actuators: source reconciliation and taxonomy (15 December 2026)

Task WH-COMPONENTS-ACTUATORS-GROK-20261215. Source: the public compilation at https://actuators.apps.grok.bot/, read on 2026-12-15. It is used for discovery only. Its values are never recorded as verified specifications.

## Inventory and reconciliation

The source holds one table of 181 entries from 19 makers. Every entry has a target record; the row-level mapping is [actuators-mapping-2026-12-15.csv](actuators-mapping-2026-12-15.csv).

| | Entries |
|---|---|
| Already in Components, enriched (CMP-ACT-001, 002 and 003) | 3 |
| New records (CMP-ACT-019 to CMP-ACT-196) | 178 |
| Total | 181 |

No entry is excluded or merged with another: each one is a distinct model or reduction variant as its maker names it. The workbook list goes from 212 to 390 products and the public catalogue from 213 to 391. The difference of one existed before: CMP-TAC-005 is published but is no longer in the workbook list, and this work leaves it as it is. Existing IDs, URLs and records are kept.

Per maker: Steadywin 25, CubeMars 24, HighTorque Robotics 22, LKMTech 19, MyActuator 17, DAMIAO 13, ENCOS 11, RobStride 10, EYOU Robot 9, Daran 8, PHYBOT 5, LinkDynamics 4, AgiBot 3, Lumos Robotics 3, Unitree 3, DEEP Robotics 2, ENVO 1, Xiaomi 1, mjbots 1.

## Evidence coverage

| Evidence for the figures | Entries |
|---|---|
| Maker page, datasheet or manual (one of them, Xiaomi CyberGear, through an unofficial translation) | 162 |
| Distributor listing only (LKMTech; the maker site was unreachable) | 7 |
| No maker figure found | 12 |

The 12 entries without figures are EC-A10020-P2-24, EC-A13720-P1-11.4, EM-CA-89, LUM-P-60-05, HT52, PA43, P50, P80, TT4510-10, TT4510-36, TT8116-9 and qdd100 beta 3. Six have only their identity confirmed by the maker and six have only a reseller page that refused automated access (HTTP 403). Their records say so, carry no structured specification and stay pending review.

- The records hold about 2,560 sourced metrics, each with unit, conditions, URL, locator and date. Continuous (rated) and peak values are separate metrics, and stall or maximum torque is labelled as the maker labels it.
- In 50 entries the source differs from the document read. The document's value is recorded and the source's value is kept in the notes.
- In 114 entries the source gives some value that the documents read do not. It appears in the notes as unverified.
- The gear type is recorded as `unknown` for nine entries because no source read states it: DM-S3519-1EC, J60-6, J60-10, EC-A10020-P2-24, EC-A13720-P1-11.4, LUM-P-60-05, TT4510-10, TT4510-36 and TT8116-9. For DAMIAO, LKMTech and Xiaomi it comes from a third party, and the record says so.
- Prices are maker prices for CubeMars and RobStride. Other prices are third-party figures from the compilation, marked as not verified.
- The source names robots for 14 entries. No relation is created, because no robot or maker source read confirms the part.

## Taxonomy

No workbook column, dataset field or access rule changes. The filters are computed from `TECHNICAL_SPECIFICATIONS`, which the API and MCP already return, so the Worker needs no new field.

| Source criterion | Where it goes | Definition |
|---|---|---|
| Gear type | Existing filter, transmission mechanism | Component Classification, one row per product |
| Gear ratio and QDD class | New filter, reduction ratio | Up to 12:1; over 12:1 to 40:1; over 40:1 |
| Peak torque | New filter | Up to 10; over 10 to 50; over 50 to 150; over 150 N·m |
| Mass | New filter | Up to 250 g; over 250 to 500 g; over 500 g to 1 kg; over 1 kg |
| Voltage | New filter | 24, 36, 48 or 72 V as a rated value or inside a stated range |
| Communication | Existing filter, interface, extended | CAN (any), CAN FD, EtherCAT, RS485, UART |
| Encoder count | New filter | One or two |
| Integrated driver | New filter | Integrated or separate, only when the source read states it |
| Hollow shaft | New filter | Only when stated |
| IP rating | New filter | Only when stated |
| Vendor | Search and company pages | Each maker has a company page that lists its products |

A product without a figure never matches a filter. A product sold in several versions can match more than one option.

Criteria kept in the records and left out of the global filters:

- Rated torque, speeds, currents, dimensions, backlash and encoder resolution: their test conditions differ between makers, so they are read with their conditions and compared in the product comparison.
- Torque density and torque per dollar: derived figures that mix peak torque, different masses and third-party prices.
- Price: mostly unverified reseller figures.
- Headquarters and country of manufacture: 180 of 181 entries share one value.
- Typical use: an estimate of the compilation, not a maker statement.
- Robots using it: needs a source per relation and belongs in Component Robot Relations.

## Write plan

`WP-20261215-actuators-components`: 178 new Components rows, three enriched rows and 180 Component Classification rows (CMP-ACT-001 already had one); 9,456 cells, none private. It needs 178 free rows between the last product (row 213) and the CATALOGUE NOTES block (row 215): insert them at row 214, so the plan fills rows 214 to 391. The plan already names those final rows. Its preflight passes against a simulated prepared workbook with no conflicts.

The parallel enrichment plans of the same day (`WP-20261215-components-trust-01` and `-02`) update other existing rows and Component Robot Relations, and share no cell with this plan. Preflight also passes after simulating both, so the order of the writes does not matter. Component Classification needs a grid and table that reach row 186.

## Import order

The product import takes up to 50 IDs per run and checks the whole Component Classification tab against the products already stored. The classifications must therefore reach the workbook after the products are in D1:

1. Write the 181 Components operations of the plan (9,456 cells less the 1,440 of Component Classification: 8,016).
2. Run `component-links-products` in four batches: CMP-ACT-001 to 003 with 019 to 065; 066 to 115; 116 to 165; 166 to 196. Do a dry run first and check the D1 budget.
3. Write the 180 Component Classification operations of the same plan (1,440 cells) and run the full readback.
4. Run `component-links` once.

The change to `server/src/components/catalogue.js` only extends the list of metric names kept in step with the browser file. No Worker code reads that list, so the import does not need a new deployment for it.
