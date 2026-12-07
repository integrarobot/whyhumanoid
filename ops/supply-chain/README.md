# WH-20261207-SUPPLY-CHAIN-MAP: progress

Compatibility: branch `claude/stoic-maxwell-432hsy-supply-chain` (PR 637, head f4e92c6957c20c3700e8d569e152cc326278b1a8, accepted by Codex). Continuation: branch `claude/stoic-maxwell-432hsy-supply-chain-publish`, based on that head; the exact head is the continuation PR head. This file is updated at each checkpoint.

## Checkpoint 1: material / MAT and thermal_material / THM compatibility (PR 637)

- `server/src/components/catalogue.js`: two additive classes after `screw`, prefixes `MAT` and `THM`, no reviewed metrics. Raw materials, material families and thermal-interface materials, never structures, parts or robot qualifications.
- `assets/components-core.js`: `FAMILIES.material` and `FAMILIES.thermal_material` (labels, plurals, notes, no comparison metrics), appended to `FAMILY_ORDER`. The class vocabulary test keeps server and client equal.
- `server/test/components.test.js`: an MAT and a THM product validate; a mismatched prefix and tactile-only columns are rejected.
- `ops/supply-chain/material-write-plan.json`: Codex's reviewed plan, byte-identical (SHA-256 1fd24a5b4e0e00da87f9890c89cd65c05ad1b85ee63d4b46458e09567e52834c). Components A106:AS115, ten rows, CMP-MAT-001 to CMP-MAT-009 and CMP-THM-001.
- Generated pages rebuilt with `tools/build-pages.mjs` and `tools/build-site.mjs` (asset version bump only).

Local evidence on this head:

- The plan's ten rows pass the hardware import path (`tabValues` → `normalizeTab` → `componentProblems`) with `problems []`; on `main` they fail with `COMPONENT_CLASS "material" is not in the reviewed vocabulary`.
- `server` `npm test`: 602 pass, 0 fail.
- `tools/check-public.mjs`, `tools/check-csp.mjs` (0 problems), `tools/build-pages.mjs --check`: green. Anatomy and component-links tests: 15 pass.

## Checkpoint 2: the 28/4/6/2 cohort from the native master (continuation branch)

Private export of the native master downloaded on 7 Dec 2026 06:19 UTC (outside Git).

- Components, ID-scoped addition of the 28 new IDs (CMP-CMU-005 to CMP-VIS-016, one cohort): `export-database --only hardware --add-ids` and `export-components --add-ids`. 105 public products, counted from the rows; CMP-TAC-005 / PX-6AX and the 77 earlier products unchanged. Reviewed makers in `tools/components-makers.json` (MicroVision as current owner of Iris with Luminar as its origin, per the record's Form 10-Q source; no subsidiary joined to a parent by domain).
- Software: directory 149 to 153 and four profiles (dactyl-openai, carbon-sanctuary-ai, thingworx-ptc, fieldlink-trimble); nothing removed. `export-software --check --from` passes.
- Other Robots (legacy list): 566 to 572 (Yaskawa MOTOMAN, ROKAE, ABB Robotics, FANUC, KUKA, RightHand Robotics); nothing removed or changed.
- Simulators: 18 to 20 profiles (Unity Robotics / Simulation Pro, Unreal Engine); existing profiles unchanged.
- Evolution: CMP-TAC-021 (Touchlab) has no recorded year, so it is declared excluded, never placed.
- Server Components tests now compute counts from the published rows instead of fixed totals.

A concurrent local master-sync job prepared the same cohort; it has no pushed branch or production import in the observed state. This branch does not overwrite it; before the import, main, open PRs and live surfaces are rechecked so no record is duplicated.

## Concurrent native rows (Codex, 7 Dec 2026 06:28 UTC)

Another authorised task added seven compute products to the native Components table at rows 106 to 112 (CMP-CMU-012 to CMP-CMU-018). They are outside this delivery and are preserved: nothing here publishes, edits or removes them. HardwareCatalog now ends at row 112 and the notes start at row 115.

The material write therefore moves to A113:AS122 (insert at zero-based index 112), with the same IDs and values as the accepted plan and only the first column renumbered 113 to 122. `material-write-plan.json` on PR 637 stays as the accepted historical plan; Codex's write receipt is the authority for the rows actually written. The private export used for checkpoint 2 predates these rows; the final ID-scoped export and the import are taken from a fresh native read after the receipt, never from the earlier export. Counts stay computed from the published rows (with the seven compute products published by their own task, the native total would be 122).

## Checkpoint 3: materials, six-block design and Software heading (continuation branch)

Codex receipts (7 Dec 2026): PR 637 merged at 7a3902ef; compatible Worker live in TEST and production; ten native material rows written at A113:AS122 and reread 450/450; the 38 hardware additions (28 + 10) imported to production by ID (dry run 47765184919, apply 47765402532) and verified through the API and the MCP, 115 products, the 77 earlier rows unchanged.

- Materials: CMP-MAT-001 to CMP-MAT-009 and CMP-THM-001 added by ID from the native master read at 06:36 UTC (`export-database --only hardware --add-ids`, `export-components --add-ids`): 115 public products. Reviewed makers: Toray, Hexcel, Mitsubishi Chemical, 3M, DuPont, BASF and Covestro (both "product family"), ATI (distinct from ATI Industrial Automation), ArcelorMittal and Evonik, each with its official homepage. Family entries stay families; no grade is invented and no fibre and laminate figures are compared.
- Components page: "The hardware stack, by function" replaces the counts strip and the family list. Six blocks (Perception & feedback; Hands & manipulation; Motion & transmission; Compute; Energy & power; Materials & thermal interfaces), each with an outline icon, purpose, a total that opens the catalogue filtered to the block (`?grp=`), family chips with their counts (`?fam=`) and sourced maker examples linking product passports (`tools/components-supply-examples.json`, validated at build time). Every vocabulary family belongs to exactly one block (build-time assertion); a block without rows would read "Not yet catalogued". Totals today: 40, 16, 21, 11, 17 and 10, sum 115. The catalogue has a visible "Function" filter for `grp`. Links to AI & software, Simulators, Humanoids, Other robots, Deployments and Integrators. No demo badge, 77/105 selector or "Researched addition" markers. Static and readable without JavaScript; external CSS and JS only (CSP 0 problems).
- The compute block is labelled "Compute" (not "Onboard compute"), so data-centre products published by their own task (PR 640) are never implied to be fitted on a robot.
- Software: Codex added the native heading "Robotics research and industrial software" at row 136. The importer only treats reviewed headings as section rows, so the heading is added to `sectionHeadings` in `server/src/datasets.js` (the Worker needs this list before a Software import). Regenerated from the 06:45 native master with the separate task's 22 NVIDIA resources held out: only `_row` and `group` of our four rows change; the 149 earlier rows are identical.
- Import workflow: new scope `software-other-robots` (Software and Other Robots directories only), with tests.
- Fix: source addresses containing `&` were cut at `&amp` in passports (`linkify` in `assets/components-core.js`), with a test.
- Browser (headless, local build): 320, 390, 768 and 1440 px, with and without JavaScript: no horizontal overflow, six blocks, totals 115, family chips and examples link correctly, keyboard order block total, family chips, examples, visible focus.

## Concurrent work kept out

- CMP-CMU-012 to CMP-CMU-018 and the 22 NVIDIA Software resources, plus sim_physx, belong to PR 640. This branch does not publish them; when PR 640 lands first, this branch merges main and keeps both cohorts (final Components total 122).

## Next steps

1. Codex reviews this head; CI green; merge; Pages.
2. Worker with the new Software heading (Codex), then the Software and Other Robots directory import (Codex owns imports), reusing PR 640's Software snapshot if it lands first.
3. Web, API and MCP verification of all 50 records and PX-6AX; the delivery record.
