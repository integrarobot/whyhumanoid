# Battery supply chain: master contract, version 1

Pilot of 9 Dec 2026 (WH-20261209-BATTERY-SUPPLY-CHAIN). Three optional native tabs of the master workbook are the
editable source. `data/components/battery-supply-chain.json` is their public projection, written only by
`node --no-warnings tools/export-battery-supply-chain.mjs --from <private export> --exported-at <ISO>` and checked by
`--check [--from <export>]` in CI. The validator is `server/src/battery/contract.js`, shared by the exporter, the web
generator, the HTTP API and the MCP tool; generic checks, the tab reader and the bounded public reader are shared with
the actuation and tactile pilots (`server/src/supply-chain/`). `ops/battery-supply-chain/intended-rows.json` equals
the native read-back that Codex returned on 2026-12-09T05:49:13Z after writing the three tabs (read-back file of 55,559
bytes, SHA-256 `d1d65581e805fd913e0587f054602be60b06902fb4c7b7ef77c2f69c15dc4d83`, kept outside Git). It is never
published and serves the tests as an in-memory workbook; the exporter must reproduce the published snapshot from it
exactly. A later change goes to the master first, then a new read-back replaces the file.

Without the three tabs the exporter writes nothing and the page is not built. Components A:AS and the Actuation and
Tactile tabs are not touched; no D1 table, migration or import is involved; access, prices and quotas do not change. No
product is added: the catalogue unit stays the product, model or version of Components, and generic nodes are never
counted with products.

## Scope

Cell-to-pack integration only: cell grouping and interconnects, sensing and monitoring, protection and switching,
balancing, host and charger interfaces, and in-process assembly checks. No mining, electrochemistry, active-material
manufacture, recycling or market map. Two scopes that never mix, set per branch by `scope_type`:

- **`illustrative_architecture`**: generic dependencies with sourced processes. It is never the bill of materials,
  construction or supplier list of a product. It has no identified catalogue constituents
  (`anchor_component_ids = []`); catalogue cells, packs and ICs appear only as context, and its generic nodes never
  carry a product's name or BOM designators.
- **`reference_design`**: one published electronics reference design with its own identity (`reference_identity`),
  frozen to the guide, BOM and schematic revisions in `design_revision`. Version 1: Texas Instruments TIDA-010208
  (guide TIDUEY5, January 2021; BOM TIDM789 rev E1, 2020-12-10; schematic TIDM788 rev E1), BQ76952 population. It
  documents that board version, not a qualified pack, a humanoid battery or a commercial product, and it is distinct
  from the BQ76952EVM and from any RRC pack. TI's resource terms are not an open-hardware licence.

The root of every branch is its own `design_root` node, never a catalogue product. A catalogue product inside a
reference design is an identified constituent (`component_reference`): it must be listed in `anchor_component_ids`, it
is reached by a documented `contains` relation from its design, and it never contains anything, so a query for the
product returns its role on the board, never the board's BOM as the product's own parts.

## Tabs

Headers are exact, lowercase, in this order. Every cell is text unless stated. JSON cells are strict JSON. Dates are
`YYYY-MM-DD`. URLs are https, with no credentials and no Google Docs or Drive host. Text cells contain no `<` or `>`.
Only rows with `status = published` reach a reader. `draft` rows are validated for shape like published ones and then
dropped; a draft may name a product that is not yet published, and its display order and relation triple may repeat a
published row it is meant to replace.

### Battery Supply Chain Branches (A:R)

`branch_id | display_order | scope_type | name | summary | reference_identity | design_revision | anchor_component_ids | context_component_ids | rights_note | rights_url | applies_to | not_universal | knowledge_gap | qualification_question | entry_node_id | checked_at | status`

- `branch_id`: `bsc_b_[a-z0-9_]+`, unique. `display_order`: integer 1-20, unique.
- `scope_type`: `illustrative_architecture` or `reference_design`.
- `reference_identity`: the design's own identity (for a generic architecture, says so).
- `anchor_component_ids`: JSON array (0-6) of published Components ids identified as constituents of the design;
  always `[]` for an illustrative architecture. `context_component_ids`: JSON array (0-6) of published Components ids
  shown only as context; never also an anchor of the same branch; never a recipient of the design's parts.
- `rights_note` required; `rights_url` https or empty.
- `entry_node_id`: the branch's own `design_root` node.
- `not_universal`, `knowledge_gap` and `qualification_question` are required.

### Battery Supply Chain Nodes (A:O)

`node_id | branch_id | display_order | node_type | name | function | component_ids | organisation | designators | revision_scope | sources | checked_at | limitations | open_questions | status`

- `node_id`: `bsc_n_[a-z0-9_]+`, unique. `branch_id`: exactly one branch (nodes are not shared between scopes).
  `display_order`: integer 1-60, unique within its branch.
- `node_type`: `design_root` (exactly one per branch), `component_reference`, `subassembly` (a functional block),
  `part`, `material`, `process`, `equipment`, `firmware_software` (a software resource) or `interface`.
- `component_ids`: JSON array. A `component_reference` names exactly one id from its branch's
  `anchor_component_ids`, only in a reference design; every other node type names none.
- `organisation`: the maker as named by the source, or empty. Naming a maker is identity, not a supplier relationship.
- `designators`: BOM reference designators as listed (for example `Q1-Q16`), only in a reference design; otherwise
  empty.
- `sources`: JSON array (1-6) of `{"url","publisher","locator","revision","source_date"}`; `revision` required;
  `source_date` may be empty.
- `limitations` required. `open_questions`: JSON array (0-6) of strings.

### Battery Supply Chain Relations (A:P)

`relation_id | from_node_id | to_node_id | relation_type | evidence_status | claim | revision_scope | condition | source_url | source_publisher | source_locator | source_revision | source_date | checked_at | limitations | status`

- `relation_id`: `bsc_r_[a-z0-9_]+`, unique. Both ends are published nodes of the same branch; no self-relation; no
  duplicate `(from, to, relation_type)`.
- `relation_type` and the node types it may join (from, to):
  - `contains`: design root or functional block, to functional block, part, catalogue product or interface;
  - `measures`: catalogue product, part or block, to part or block;
  - `drives`: catalogue product or part, to part or block;
  - `communicates_with`: catalogue product, part or block, to catalogue product, part or interface;
  - `does_not_provide`: design root, to interface, part, block or software (documented only);
  - `used_with_externally`: design root, to block, part, equipment or software outside the design;
  - `checked_by`: design root, block or part, to process;
  - `made_by_process`: block or part, to process; `made_from_material`: block or part, to material;
  - `process_uses_equipment`: process, to equipment.
- `evidence_status`: `documented_relationship` (the source states it for the revision shown), `general_dependency`
  (how cell-to-pack integration generally works, not a product's BOM) or `hypothesis` (not established; may leave the
  source empty). The first two need `source_url`, `source_publisher`, `source_locator` and `source_revision`.
- `revision_scope` and `limitations` are required on every relation.

## Public snapshot

`{ version: 1, exported_at, branches, nodes, relations, counts }`, one object per published row with the header names
as keys, JSON cells parsed and `display_order` as an integer. `counts` holds branches (and by scope), nodes by type,
relations by evidence status and by relation type. No metrics: no voltage, capacity, energy, current, cost, yield,
lead time, lifetime, runtime, chemistry grade, safety or certification value, and no series or parallel arithmetic.
Zero suppliers is a valid state.

## Readers

- Web: `/components/battery-supply-chain/`, linked from the Energy block of the hardware stack, from the anatomy's
  energy detail and from the passports of the anchor and context products. Every branch, node and relation has a
  permanent anchor (`#bsc_b_...`, `#bsc_n_...`, `#bsc_r_...`).
- HTTP: `GET /v1/atlases/battery-supply-chain`, with at most one of `node=<bsc_n_...>` or `component=<CMP-...>`. A node
  returns it, its relations, the nodes at the other end and their branch. An anchor product returns its node in the
  reference design with `component_role: "identified_constituent"`: its board-level relations and their nodes, never
  the rest of the BOM as its parts. A context product returns its branch only, with `component_role: "context_only"`,
  `context_only: true` and no nodes or relations. Unknown ids return 404 `unknown_node` or `unknown_component`; any
  other, combined or repeated parameter returns 400 `unsupported_atlas_parameters`.
- MCP: `get_atlas` with `name=battery-supply-chain` and the same optional `node` or `component` (strict arguments).
- CLI: `atlas battery-supply-chain`.

## Version 1 contents (read-back of 9 Dec 2026)

Two branches, 30 nodes and 33 relations: 19 documented relationships, 14 general dependencies, no hypothesis, no
supplier and no metric. The counts live only in the snapshot; tests derive them from the read-back and never hardcode
them.

- **Illustrative pack architecture** (`bsc_b_pack_architecture`): design root, cells, cell groups and interconnects,
  sensing, protection and switching, balancing, data and charging interfaces, enclosure and mechanical integration,
  and processes (thermal and dimensional design review; polarity, weld, string-voltage, continuity and diode checks,
  from Epec's "Electrical Tests" section, post dated 2017-12-12, and its battery-enclosure design page). No catalogue
  constituent; Molicel P45B and P50B, the two RRC2054 versions and CMP-PWR-016 are context only. Balancing is cited as
  conditional (§2.3 of the TI guide); charger compatibility needs product-specific validation.
- **TIDA-010208** (`bsc_b_tida_010208`): board root, BQ76952 (`CMP-PWR-002`, U1) as the only identified
  constituent, host MCU, high-side and balancing switches, shunts, thermistors, fuse, CAN transceiver, the CAN interface
  explicitly labelled not supported, the separate BQ77216 secondary-protection add-on, the bench test with a simulated
  16-cell stack, its equipment and TI's software resources. The seven relations pending in the first plan are
  confirmed against schematic E1 sheets 2, 3 and 6 and guide page 4, figure 2-1 (I2C link).

Open gaps, stated on the page: the model-specific insulation stack, mechanical and thermal validation, complete pack
BOM and product qualification; which cells or BMS electronics any catalogue pack or humanoid battery uses; any use of
TIDA-010208 in a production pack or a humanoid robot.
