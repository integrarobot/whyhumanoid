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

## Next step that needs Codex

1. Deploy the Worker from merged PR 637 (the Components validators run in the Worker import).
2. Write the ten native material rows from the committed plan and return the write receipt.
3. Review the continuation PR (cohort data and six-block design).

## Pending on the continuation branch

- Six-block Components design (Perception & feedback; Hands & manipulation; Motion & transmission; Onboard compute; Energy & power; Materials & thermal interfaces), counts computed from data.
- After the receipt: the ten materials by ID, bounded production imports (Components by ID, Software, Other Robots), web, API and MCP verification of all 50 records, screenshots and the delivery record.
