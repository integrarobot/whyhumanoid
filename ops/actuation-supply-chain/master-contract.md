# Actuation supply chain: master contract, version 1

Pilot of 8 Dec 2026 (WH-20261208-ACTUATION-SUPPLY-CHAIN). Four optional native tabs of the master workbook are the
editable source. `data/components/actuation-supply-chain.json` is their public projection, written only by
`node --no-warnings tools/export-actuation-supply-chain.mjs --from <private export> --exported-at <ISO>` and checked by
`--check [--from <export>]` in CI. The validator is `server/src/actuation/contract.js`, shared by the exporter, the
web generator, the HTTP API and the MCP tool. `ops/actuation-supply-chain/intended-rows.json` is the reviewed write plan
for the native writer; it is not a maintained source and is never published.

Without the four tabs the exporter writes nothing and the page is not built. Components A:AS is not touched; no D1
table, migration or import is involved; access, prices and quotas do not change.

## Tabs

Headers are exact, lowercase, in this order. Every cell is text unless stated. JSON cells are strict JSON. Dates are
`YYYY-MM-DD`. URLs are https, with no credentials and no Google Docs or Drive host. Text cells contain no `<` or `>`.
Only rows with `status = published` reach a reader. `draft` rows are validated for shape like published ones (types, closed vocabularies, dates, sources, text, ids unique across the whole tab) and then dropped; a draft may name a product that is not yet published, and its display order and relation triple may repeat a published row it is meant to replace.

### Actuation Supply Chain Branches (A:K, native table `ActuationBranches`)

`branch_id | display_order | name | summary | applies_to | not_universal | knowledge_gap | qualification_question | entry_node_id | checked_at | status`

- `branch_id`: `asc_b_[a-z0-9_]+`, unique. `display_order`: integer 1-20, unique.
- `entry_node_id`: a published node of the branch (where entry links land).
- `not_universal`, `knowledge_gap` and `qualification_question` are required: every branch states where it does not apply,
  what is not known and what a company must qualify.

### Actuation Supply Chain Nodes (A:N, native table `ActuationNodes`)

`node_id | branch_ids | display_order | node_type | name | function | component_ids | organisation | architecture_scope | sources | checked_at | limitations | open_questions | status`

- `node_id`: `asc_n_[a-z0-9_]+`, unique.
- `branch_ids`: JSON array of 1-2 branch ids. `display_order`: integer 1-50, unique within each branch.
- `node_type`: `component_reference`, `material_family`, `part_family`, `process` or `equipment`.
- `component_ids`: JSON array of exact public Components ids (`CMP-...`). A `component_reference` has exactly one; a
  `material_family` may list catalogue examples of the family; `part_family`, `process` and `equipment` have none. Every
  id must be a published Components product at export time. Process and equipment nodes are never Components products
  and are never counted with them.
- `organisation`: the maker or source organisation the node is attributed to, or empty.
- `sources`: JSON array (1-6) of `{"url","publisher","locator","source_date"}`; `source_date` may be empty.
- `limitations`: required. `open_questions`: JSON array (0-6) of strings.

### Actuation Supply Chain Relations (A:N, native table `ActuationRelations`)

`relation_id | from_node_id | to_node_id | relation_type | evidence_status | claim | scope | source_url | source_publisher | source_locator | source_date | checked_at | limitations | status`

- `relation_id`: `asc_r_[a-z0-9_]+`, unique. Both ends are published nodes; no self-relation; no duplicate
  `(from, to, relation_type)`.
- `relation_type`: `contains`, `requires_material`, `made_by_process`, `inspected_by`, `process_supported_by_equipment`
  or `documented_supplier_of`.
- `evidence_status`:
  - `documented_relationship`: the source explicitly supports the parties and the relationship within `scope`;
  - `general_dependency`: explains a family or architecture, not a product's bill of materials or commercial supplier;
  - `hypothesis`: not established; shown as an open link, never as supply.
- Rules: `documented_supplier_of` requires `documented_relationship`; a `hypothesis` never uses
  `documented_supplier_of`; `documented_relationship` and `general_dependency` require `source_url`, `source_publisher`
  and `source_locator`; a `hypothesis` may leave the source empty and states its basis in `claim`.
  `process_supported_by_equipment` goes from a `process` node to an `equipment` node; `made_by_process` and
  `inspected_by` end at a `process` node; `requires_material` ends at a `material_family` node.

### Actuation Supply Chain Metrics (A:Q, native table `ActuationMetrics`)

`metric_id | node_id | metric_kind | value | unit | qualifier | period | geography | denominator | method | source_url | source_publisher | source_locator | source_date | checked_at | limitations | status`

- `metric_id`: `asc_m_[a-z0-9_]+`, unique; `node_id` a published node.
- `metric_kind`: `geographic_concentration`, `capacity`, `realised_production`, `planned_target`, `lead_time` or
  `attributed_estimate`. These are different kinds and are never combined.
- `value`: a number, or empty for unknown (exported as null, never zero). `qualifier`: `exact`, `approximately`,
  `up_to`, `at_least` or `not_disclosed` (`not_disclosed` if and only if the value is empty). `percent` values are 0-100
  and need a `denominator`.
- `period`, `denominator`, `method`, the source fields and `limitations` are required.

## Public snapshot

`{ version: 1, exported_at, branches, nodes, relations, metrics, counts }`, one object per published row with the
header names as keys, JSON cells parsed, `display_order` as integers and `value` as a number or null. `counts` holds
the number of branches, nodes by type, relations by evidence status and metrics, computed from the rows. The export
fails, and the previous snapshot stays, on any unknown header, id, enum, reference, date, URL or component id.

## Readers

- Web: `/components/actuation-supply-chain/`, linked from the motion and materials blocks of the hardware stack and
  from the motor and reducer parts of the anatomy joint. Every branch and node has a permanent anchor
  (`#asc_b_...`, `#asc_n_...`).
- HTTP: `GET /v1/atlases/actuation-supply-chain`, with at most one of `node=<asc_n_...>` or `component=<CMP-...>`
  (the matching nodes, their relations, the nodes at the other end, their metrics and branches). Unknown ids return
  404 `unknown_node` or `unknown_component`; any other parameter returns 400 `unsupported_atlas_parameters`.
- MCP: `get_atlas` with `name=actuation-supply-chain` and the same optional `node` or `component`.
- CLI: `atlas actuation-supply-chain`.
