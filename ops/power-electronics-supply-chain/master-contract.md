# Power electronics and motor control supply chain: master contract, version 1

Pilot of 9 Dec 2026 (WH-20261209-POWER-ELECTRONICS-SUPPLY-CHAIN). Three optional native tabs of the master workbook are
the editable source. `data/components/power-electronics-motor-control-supply-chain.json` is their public projection,
written only by `node --no-warnings tools/export-power-electronics-supply-chain.mjs --from <private export> --exported-at <ISO>`
and checked by `--check [--from <export>]` in CI. The validator is `server/src/power-electronics/contract.js`, shared by
the exporter, the web generator, the HTTP API and the MCP tool; generic checks, the tab reader and the bounded public
reader are shared with the earlier pilots (`server/src/supply-chain/`).

`ops/power-electronics-supply-chain/intended-rows.json` holds the rows of the three native tabs. Claude proposed them
on 9 Dec 2026 from the public ST originals as Codex read them (Claude could not reach st.com from its environment).
Codex checked every row against UM2850 Rev 1 and DS13630 Rev 3, wrote the three tabs as the sole native writer, read
them back (1,766 new cells; the 10,293 earlier cells unchanged) and sent public-source corrections, not a workbook
export; they are applied here. The file's `tabs` serialise (indent 2, trailing newline) to 84,793 bytes with SHA-256
`f93e4fc79fe886e68d51a191292e4cc2cebe2cccae92760f7f86dce96efc7ac4`, the digest Codex reported for its native read-back
(exported_at 2026-12-09T11:38:14.399Z). Codex compares the published result with the native read-back independently
before release. The file is never published and serves the tests as an in-memory workbook. A later change goes to the
master first, after a new scoped source review.

Without the three tabs the exporter writes nothing and the page is not built. Components A:AS and the Actuation,
Tactile, Battery and Force/torque tabs are not touched; no D1 table, migration or import is involved; access, prices
and quotas do not change. No product is added.

## Scope

What sits between a DC bus and a motor's phases on one documented motor-drive evaluation board: the ST EVSPIN32G4
(version with heatsink) as UM2850 Rev 1 (27 April 2021, 32 pages; bill of materials pp. 18-20, schematics pp. 21-26)
documents it. No physical PCB revision is established; the scope is the manual's documented configuration, not a
guessed PCB revision or the current design-file download. The EVSPIN32G4NH (no heatsink or gap filler, lower stated
current rating), the EVSPIN32G4-DUAL, STDRIVE101 boards and later revisions are outside it. No semiconductor market map,
supplier, factory process, cost, lead time, efficiency, rating, certification or robot performance.

The current STSPIN32G4 datasheet (DS13630 Rev 3, May 2026, 48 pages) describes the IC's functions. It is cited for the
functions inside the package and kept apart from the 2021 board and its firmware: a function the IC offers is not a
board part and is not established as enabled.

Four system boundaries never merge: the catalogue IC (`CMP-CTL-002`, STSPIN32G4), the external power stage and other
board parts, the evaluation board, and a complete robot drive (not represented). The IC is an identified constituent
of the board (BOM U1). Its query returns its board-level role and the functions it integrates, never the other board
parts as its own. The EPOS4 (`CMP-CTL-001`) and HVC 5422C (`CMP-CTL-003`) are not part of this pilot.

## Tabs

Headers are exact, lowercase, in this order. Every cell is text unless stated. JSON cells are strict JSON. Dates are
`YYYY-MM-DD`. URLs are https, with no credentials and no Google Docs or Drive host. Text cells contain no `<` or `>`.
Only rows with `status = published` reach a reader. `draft` rows are validated for shape like published ones and then
dropped.

### Power Electronics Supply Chain Branches (A:S)

`branch_id | display_order | scope_type | name | summary | board_identity | document_revision | ic_document_revision | anchor_component_ids | context_component_ids | rights_note | rights_url | applies_to | not_universal | knowledge_gap | qualification_question | entry_node_id | checked_at | status`

- `branch_id`: `pesc_b_[a-z0-9_]+`, unique. `display_order`: integer 1-20, unique. Version 1 has one branch.
- `scope_type`: `documented_board`.
- `anchor_component_ids`: JSON array (0-6) of published Components ids identified on the board; each needs its
  `component_reference` node and a documented `contains` from the board. `context_component_ids`: JSON array (0-6),
  never also an anchor; a context query returns the branch only, with no nodes or relations.
- `rights_note` required; `rights_url` https or empty.
- `entry_node_id`: the branch's own `design_root`, never a catalogue product.

### Power Electronics Supply Chain Nodes (A:P)

`node_id | branch_id | display_order | node_type | population | name | function | designators | component_ids | organisation | revision_scope | sources | checked_at | limitations | open_questions | status`

- `node_id`: `pesc_n_[a-z0-9_]+`. `branch_id`: one published branch (a string, not a list). `display_order`: 1-80,
  unique in the branch.
- `node_type`: `design_root`, `component_reference`, `embedded_function`, `functional_block`, `part`, `interface`,
  `firmware_software`, `external_equipment`.
- `population` and the types that admit it:

  | population | meaning | node types |
  |---|---|---|
  | `system` | the board as a whole | `design_root` |
  | `fitted` | listed as mounted on the board | `component_reference`, `functional_block`, `part`, `interface` |
  | `not_mounted` | unfitted position or predisposition | `functional_block`, `part`, `interface` |
  | `open_by_default` | jumper open as supplied | `part` |
  | `embedded_in_ic` | a function inside the STSPIN32G4 | `embedded_function` |
  | `firmware_dependent` | requires firmware configuration; no installed binary or active setting is established unless the source says so | `embedded_function`, `firmware_software` |
  | `alternative_configuration` | a reconfiguration, not the default | `functional_block` |
  | `external` | outside the board and its BOM | `firmware_software`, `external_equipment` |

- `designators`: board designators as printed (for example `Q1-Q6`), or empty; only board items carry them.
- `component_ids`: JSON array, exactly one id on a `component_reference` (which must be a branch anchor), `[]` otherwise.
- `sources`: JSON array (1-6) of objects with exactly `url`, `publisher`, `locator`, `revision`, `source_date`
  (`YYYY-MM-DD` or empty).
- `open_questions`: JSON array of up to 6 strings.

### Power Electronics Supply Chain Relations (A:P)

`relation_id | from_node_id | to_node_id | relation_type | evidence_status | claim | revision_scope | condition | source_url | source_publisher | source_locator | source_revision | source_date | checked_at | limitations | status`

- `relation_type` (allowed from → to node types):
  `contains` (design_root, functional_block → part, functional_block, component_reference, interface),
  `configured_as` (design_root → functional_block), `alternative_to` (functional_block → functional_block),
  `predisposed_for` (design_root → part, functional_block, interface), `integrates` (component_reference,
  embedded_function → embedded_function), `drives` (embedded_function → functional_block), `charges`
  (embedded_function → part), `connected_to`, `powers`, `feeds` (→ embedded_function), `monitors`
  (embedded_function → functional_block), `can_stop` (embedded_function → embedded_function, condition required),
  `enabled_by` (embedded_function → firmware_software), `configures` (part → embedded_function), `placed_near`,
  `cools` (part → functional_block), `thermal_interface_for` (part → part), `programs` (functional_block →
  embedded_function), `generated_by` and `runs_on` (firmware_software → firmware_software, embedded_function),
  `distinct_from`.
- `evidence_status`: `documented_relationship`, `general_dependency` or `hypothesis`. `distinct_from`, `can_stop`,
  `enabled_by`, `predisposed_for`, `alternative_to` and `configured_as` must be documented.
- Population rules: a `not_mounted` item is joined only by `predisposed_for` or `distinct_from`; an `open_by_default`
  item only by `predisposed_for`, `configures` or `distinct_from`; an `alternative_configuration` only by
  `alternative_to` (towards the fitted default) or `distinct_from`. `contains` and `configured_as` join only the board
  and fitted items. A catalogue product only `integrates` its own functions (or is `distinct_from` something): it never
  contains, drives or powers board parts.
- A relation joins two nodes of the same branch. Documented and general relations need a https source, publisher,
  locator and revision.

## Readers

- Web: `/components/power-electronics-motor-control-supply-chain/`, static and complete without JavaScript, with a
  population badge on every card; entries from the Motion & transmission block of the Components map, from the Anatomy
  joint panel "Encoder and feedback" (which lists controllers) and from the STSPIN32G4 passport. The page links to the
  actuation supply chain pilot; no earlier pilot link is replaced.
- HTTP `GET /v1/atlases/power-electronics-motor-control-supply-chain`, discovery in `/v1/atlases`, MCP `get_atlas` with
  the same name and CLI `atlas power-electronics-motor-control-supply-chain`; at most one exact `node` or `component`.

## Rights

UM2850 is copyright STMicroelectronics 2021, all rights reserved, and grants no intellectual property licence (p. 32).
Downloadable design files are not an open-hardware licence. The public pages give their own factual summaries and
link the originals; they reproduce no drawings, schematics, manufacturing files, bill of materials or substantial
passages, and no wiring, rework, flashing, start-up or test procedure.
