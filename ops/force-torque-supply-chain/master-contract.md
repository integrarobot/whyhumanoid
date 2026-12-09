# Force/torque sensing supply chain: master contract, version 1

Pilot of 9 Dec 2026 (WH-20261209-FORCE-TORQUE-SUPPLY-CHAIN). Three optional native tabs of the master workbook are the
editable source. `data/components/force-torque-sensing-supply-chain.json` is their public projection, written only by
`node --no-warnings tools/export-force-torque-supply-chain.mjs --from <private export> --exported-at <ISO>` and checked
by `--check [--from <export>]` in CI. The validator is `server/src/force-torque/contract.js`, shared by the exporter, the
web generator, the HTTP API and the MCP tool; generic checks, the tab reader and the bounded public reader are shared
with the earlier pilots (`server/src/supply-chain/`). `ops/force-torque-supply-chain/intended-rows.json` is the proposed
write plan for the native writer; once Codex returns the exact native read-back, the read-back is canonical, the plan
is replaced by it, is never published and serves the tests as an in-memory workbook.

Without the three tabs the exporter writes nothing and the page is not built. Components A:AS and the Actuation,
Tactile and Battery tabs are not touched; no D1 table, migration or import is involved; access, prices and quotas do
not change. No product is added, and generic nodes are never counted with products.

## Scope

Six-axis force/torque sensing with silicon (semiconductor) strain gauges, from the transducer to a host computer. No
worldwide sensor market, no other sensing principle, no factory process. Two scopes that never mix, set per branch by
`scope_type`:

- **`family_architecture`**: how one manufacturer describes the transduction and integration architecture of a sensor
  family (ATI: machined monolithic body with beams, semiconductor gauges, conditioning electronics, cabling, adapters,
  frame and saturation). It is not the bill of materials of any model and it has no identified catalogue constituents
  (`anchor_component_ids = []`); catalogue sensors appear only as context.
- **`documented_configuration`**: one measurement system as a manufacturer manual illustrates it, frozen to that manual
  revision and figure. Version 1: the ATI DAQ F/T system of manual 9620-05-DAQ-25, Section 2.1 and Figure 2.1
  (TW-MINI58, IFPS-1, external power supply, IFPS-to-DAQ cable, USB data acquisition device, USB cable, host computer
  and ATI software). The manual's other interface systems are alternatives, never installed parts of it.

Every node has a `scope_level`: `family` (family branch only), `illustrated_configuration` (configuration branch) or
`serial_specific` (configuration branch, only a calibration operation or its data: each sensor's calibration matrix
exists per serial number and no coefficients are published or inferred).

The catalogue record Mini58 (SI-700-30 calibration, `CMP-FTS-002`) is context for the configuration: the illustration
shows a Mini58, but a calibration name does not identify a purchased interface or a serial number. Mini45
(`CMP-FTS-001`) is context for the family. The Robotiq FT 300-S (`CMP-FTS-003`) measures capacitance and is outside the
scope: nothing of ATI's architecture or configuration is attributed to it. A context product query returns its
branches only, with no nodes or relations. `component_reference` nodes remain possible for a future model-specific
configuration with stronger evidence; version 1 has none.

## Tabs

Headers are exact, lowercase, in this order. Every cell is text unless stated. JSON cells are strict JSON. Dates are
`YYYY-MM-DD`. URLs are https, with no credentials and no Google Docs or Drive host. Text cells contain no `<` or `>`.
Only rows with `status = published` reach a reader. `draft` rows are validated for shape like published ones and then
dropped.

### Force Torque Supply Chain Branches (A:R)

`branch_id | display_order | scope_type | name | summary | reference_identity | document_revision | anchor_component_ids | context_component_ids | rights_note | rights_url | applies_to | not_universal | knowledge_gap | qualification_question | entry_node_id | checked_at | status`

- `branch_id`: `ftsc_b_[a-z0-9_]+`, unique. `display_order`: integer 1-20, unique.
- `scope_type`: `family_architecture` or `documented_configuration`.
- `anchor_component_ids`: JSON array (0-6) of published Components ids identified as items of a documented
  configuration; always `[]` for a family architecture. `context_component_ids`: JSON array (0-6), never also an anchor.
- `rights_note` required (the ATI documents are all rights reserved, not an open-hardware licence); `rights_url` https
  or empty.
- `entry_node_id`: the branch's own `design_root` node.

### Force Torque Supply Chain Nodes (A:O)

`node_id | branch_id | display_order | node_type | scope_level | name | function | component_ids | organisation | revision_scope | sources | checked_at | limitations | open_questions | status`

- `node_id`: `ftsc_n_[a-z0-9_]+`, unique; exactly one branch; `display_order` 1-60, unique within its branch.
- `node_type`: `design_root` (exactly one per branch), `component_reference`, `subassembly`, `part`, `process`,
  `equipment`, `firmware_software`, `interface` (a signal, frame or output), `data_artifact` (calibration data) or
  `operating_condition` (an operating limit such as saturation).
- `scope_level`: as above. `component_ids`: JSON array; only a `component_reference` names one anchor id.
- `sources`: JSON array (1-6) of `{"url","publisher","locator","revision","source_date"}`; `revision` required.
- `limitations` required. `open_questions`: JSON array (0-6) of strings.

### Force Torque Supply Chain Relations (A:P)

`relation_id | from_node_id | to_node_id | relation_type | evidence_status | claim | revision_scope | condition | source_url | source_publisher | source_locator | source_revision | source_date | checked_at | limitations | status`

- `relation_id`: `ftsc_r_[a-z0-9_]+`, unique; both ends published nodes of the same branch; no self-relation; no
  duplicate `(from, to, relation_type)`.
- `relation_type` (from, to): `contains` (system or block, to block, part, product, signal, equipment or software);
  `mounted_on` (part, to part or block); `connected_to` (part, block or product, to part, block, product or
  equipment); `powers`; `feeds` (signal flow); `runs_on` (software, to equipment); `carried_out_by` (operation, to
  software or equipment); `produces` (operation or block, to data or signal); `uses_data` (operation or software, to
  data); `applies_to` (operation, to signal); `limited_by` (to an operating limit); `distinct_from` (operation, to
  operation; documented only); `used_with_externally` (system root, to an item outside the configuration).
- `evidence_status`: `documented_relationship`, `general_dependency` or `hypothesis` (not established). The first two
  need `source_url`, `source_publisher`, `source_locator` and `source_revision`.

## Public snapshot

`{ version: 1, exported_at, branches, nodes, relations, counts }`. `counts` holds branches (and by scope), nodes by
type and by scope level, relations by evidence status and by type. No metrics: no range, overload, resolution,
accuracy, sampling, voltage or price value, and no calibration coefficient. Zero suppliers is a valid state.

## Readers

- Web: `/components/force-torque-sensing-supply-chain/`, linked from the Components sensing block, the anatomy's
  force/contact detail and the passports of the context products. Every branch, node and relation has a permanent
  anchor (`#ftsc_b_...`, `#ftsc_n_...`, `#ftsc_r_...`).
- HTTP: `GET /v1/atlases/force-torque-sensing-supply-chain`, with at most one of `node=<ftsc_n_...>` or
  `component=<CMP-...>`. A node returns it, its relations, the nodes at the other end and their branch. A context
  product returns its branches only, with `component_role: "context_only"`, `context_only: true` and no nodes or
  relations. Unknown ids return 404 `unknown_node` or `unknown_component`; any other, combined or repeated parameter
  returns 400 `unsupported_atlas_parameters`.
- MCP: `get_atlas` with `name=force-torque-sensing-supply-chain` and the same optional `node` or `component` (strict).
- CLI: `atlas force-torque-sensing-supply-chain`.
