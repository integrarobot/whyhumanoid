# Tactile sensing supply chain: master contract, version 1

Pilot of 8 Dec 2026 (WH-20261208-TACTILE-SUPPLY-CHAIN). Three optional native tabs of the master workbook are the
editable source. `data/components/tactile-sensing-supply-chain.json` is their public projection, written only by
`node --no-warnings tools/export-tactile-supply-chain.mjs --from <private export> --exported-at <ISO>` and checked by
`--check [--from <export>]` in CI. The validator is `server/src/tactile/contract.js`, shared by the exporter, the web
generator, the HTTP API and the MCP tool; generic checks, the tab reader, the neighbourhood query and the bounded public
reader are shared with the actuation pilot (`server/src/supply-chain/`). `ops/tactile-supply-chain/intended-rows.json`
is the reviewed write plan for the native writer, updated on 8 Dec 2026 to equal Codex's exact native read-back
(canonical input of 98421 bytes, SHA-256 `516ee583cfd4f342e0d2ce4bfa23907668cf66110f5ee714d261907c4454d78d`, after the label correction of `tsc_n_anyskin_flux`). The read-back
is canonical; the plan is not a maintained source, is never published and serves the tests as an in-memory workbook.

Without the three tabs the exporter writes nothing and the page is not built. Components A:AS and the four Actuation
tabs are not touched; no D1 table, migration or import is involved; access, prices and quotas do not change. No new
product is added: the catalogue unit stays the product, model or version of Components, and generic process, equipment,
material and part nodes are never counted with products.

## Scope

Two bounded reference designs, never a chain for all tactile sensors:

- **Optical: DIGIT** (`CMP-TAC-001`), frozen to `facebookresearch/digit-design` commit
  `de292229d43eed1deba58b856b2fe1ee04097631` (2024-03-11), the Quick Start Guide dated 6 June 2020 (SHA-256
  `0091cefc13cec467c66879e8d92abf1e1f6c99a092d217fb7bdd2e2038382206`), BOM rev 2020-1 and flex rev 2020-1 or 2021-2 as
  each row states. Design files under CC BY-NC 4.0. It does not establish the bill of materials or stock of a current
  commercial unit; GelSight Mini and DIGIT 360 are context only.
- **Magnetic: AnySkin** (`CMP-TAC-012`), frozen to the project page source `any-skin/any-skin.github.io` commit
  `e209f508b9234c528f3c07bbd97ceeefedd8c20b` (2025-06-06), the paper arXiv:2409.08276v3 (2024-09-27) and the interface
  repository `raunaqbhirangi/anyskin` commit `cb13b5b08943e60a28eecacbb7a1b7d1d28c7015` (2024-11-06, software). No
  hardware revision is published. ReSkin (`CMP-TAC-011`) is lineage only; uSkin is context only.

## Tabs

Headers are exact, lowercase, in this order. Every cell is text unless stated. JSON cells are strict JSON. Dates are
`YYYY-MM-DD`. URLs are https, with no credentials and no Google Docs or Drive host. Text cells contain no `<` or `>`.
Only rows with `status = published` reach a reader. `draft` rows are validated for shape like published ones (types,
closed vocabularies, dates, sources, text, ids unique across the whole tab) and then dropped; a draft may name a product
that is not yet published, and its display order and relation triple may repeat a published row it is meant to replace.

### Tactile Supply Chain Branches (A:Q, native table `TactileBranches`)

`branch_id | display_order | name | summary | reference_component_id | design_revision | licence | licence_url | rights_note | applies_to | not_universal | context_component_ids | knowledge_gap | qualification_question | entry_node_id | checked_at | status`

- `branch_id`: `tsc_b_[a-z0-9_]+`, unique. `display_order`: integer 1-20, unique.
- `reference_component_id`: the exact published Components id of the reference design.
- `design_revision`: the frozen revisions the branch is scoped to. `licence`, `licence_url` and `rights_note`: what the
  published licences cover and what they do not (a public design is not permission to manufacture or sell it).
- `context_component_ids`: JSON array (0-6) of published Components ids shown only as context; never the reference
  product, never a recipient of the design's parts.
- `entry_node_id`: the branch's `component_reference` node for `reference_component_id` (where entry links land).
- `not_universal`, `knowledge_gap` and `qualification_question` are required.

### Tactile Supply Chain Nodes (A:N, native table `TactileNodes`)

`node_id | branch_ids | display_order | node_type | name | function | component_ids | organisation | revision_scope | sources | checked_at | limitations | open_questions | status`

- `node_id`: `tsc_n_[a-z0-9_]+`, unique. `branch_ids`: JSON array of 1-2 branch ids (a shared node has one detail).
  `display_order`: integer 1-60, unique within each branch.
- `node_type`: `component_reference`, `subassembly`, `part`, `material` (a material base as named by the source),
  `composite` (a mixture the design makes from materials), `process`, `equipment` (including tooling and moulds),
  `firmware_software`, `signal_output` (the physical sensor output) or `signal_processing` (what is done with it: an
  offset re-zero, a learned model, or a calibration, which are kept apart).
- `component_ids`: JSON array. A `component_reference` names exactly one published Components id; every other node
  type names none.
- `organisation`: the maker as named by the source (for example "as listed in the BOM"), or empty. Naming a maker is
  identity, not a supplier relationship.
- `revision_scope`: the revision or document the node is scoped to.
- `sources`: JSON array (1-6) of `{"url","publisher","locator","revision","source_date"}`; `revision` is required (a
  commit, version or "page as read on <date>"); `source_date` may be empty.
- `limitations`: required. `open_questions`: JSON array (0-6) of strings.

### Tactile Supply Chain Relations (A:P, native table `TactileRelations`)

`relation_id | from_node_id | to_node_id | relation_type | evidence_status | claim | revision_scope | condition | source_url | source_publisher | source_locator | source_revision | source_date | checked_at | limitations | status`

- `relation_id`: `tsc_r_[a-z0-9_]+`, unique. Both ends are published nodes; no self-relation; no duplicate
  `(from, to, relation_type)`.
- `relation_type` and the node types it may join (from, to):
  - `contains`: product or subassembly, to subassembly or part;
  - `made_from_material`: product, subassembly, part or composite, to material or composite (a constituent);
  - `process_uses_material`: process, to material or composite (used in the process; not claimed as a constituent);
  - `made_by_process`: product, subassembly, part or composite, to process;
  - `process_uses_equipment`: process, to equipment;
  - `substitutes_with`: part or subassembly, to part or subassembly; `condition` required;
  - `serviced_by`: subassembly or part, to process (fitting or replacement); `condition` required;
  - `checked_by`: product, subassembly or part, to process;
  - `programmed_with`: product, subassembly or part, to firmware or software;
  - `produces_output`: product, subassembly or part, to sensor output;
  - `processed_by`: sensor output, to signal processing;
  - `derived_from`: product to product (lineage);
  - `documented_supplier_of`: any ends; requires `documented_relationship`. Unused in version 1.
- `evidence_status`:
  - `documented_relationship`: the cited source states the relationship for the revision in `revision_scope`. A
    published reference design documents composition and use within that version; it is not a current commercial
    supplier, an equivalence or a part installed in any robot;
  - `general_dependency`: explains how this kind of sensor generally works, not a product's bill of materials;
  - `hypothesis`: not established; may leave the source empty and states its basis in `claim`.
- `revision_scope` and `limitations` are required on every relation. `documented_relationship` and
  `general_dependency` require `source_url`, `source_publisher`, `source_locator` and `source_revision`.

## Public snapshot

`{ version: 1, exported_at, branches, nodes, relations, counts }`, one object per published row with the header names
as keys, JSON cells parsed and `display_order` as an integer. `counts` holds the number of branches, nodes by type,
relations by evidence status and by relation type, computed from the rows. There are no metrics in version 1: no market
size, risk score, concentration, yield, lead time or unit cost. The export fails, and the previous snapshot stays, on
any unknown header, id, enum, reference, date, URL or component id.

## Readers

- Web: `/components/tactile-sensing-supply-chain/`, linked from the Perception & feedback and Hands & manipulation blocks
  of the hardware stack, from the manipulation area of the anatomy and from the DIGIT and AnySkin passports. Every
  branch, node and relation has a permanent anchor (`#tsc_b_...`, `#tsc_n_...`, `#tsc_r_...`).
- HTTP: `GET /v1/atlases/tactile-sensing-supply-chain`, with at most one of `node=<tsc_n_...>` or `component=<CMP-...>`
  (the matching nodes, their relations, the nodes at the other end and their branches). A context product returns its
  branch only, with `context_only: true` and no nodes or relations. Unknown ids return 404 `unknown_node` or
  `unknown_component`; any other, combined or repeated parameter returns 400 `unsupported_atlas_parameters`.
- MCP: `get_atlas` with `name=tactile-sensing-supply-chain` and the same optional `node` or `component`.
- CLI: `atlas tactile-sensing-supply-chain`.
