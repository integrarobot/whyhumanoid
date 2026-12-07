# WH-20261207-SUPPLY-CHAIN-MAP: progress

Branch `claude/stoic-maxwell-432hsy-supply-chain`, opened from `main` 6270d379c. The exact head is the PR head; this file is updated at each checkpoint.

## Checkpoint 1: material / MAT and thermal_material / THM compatibility (this commit)

- `server/src/components/catalogue.js`: two additive classes after `screw`, prefixes `MAT` and `THM`, no reviewed metrics. Raw materials, material families and thermal-interface materials, never structures, parts or robot qualifications.
- `assets/components-core.js`: `FAMILIES.material` and `FAMILIES.thermal_material` (labels, plurals, notes, no comparison metrics), appended to `FAMILY_ORDER`. The class vocabulary test keeps server and client equal.
- `server/test/components.test.js`: an MAT and a THM product validate; a mismatched prefix and tactile-only columns are rejected.
- `ops/supply-chain/material-write-plan.json`: Codex's reviewed plan, byte-identical (SHA-256 1fd24a5b4e0e00da87f9890c89cd65c05ad1b85ee63d4b46458e09567e52834c). Components A106:AS115, ten rows, CMP-MAT-001 to CMP-MAT-009 and CMP-THM-001.
- Generated pages rebuilt with `tools/build-pages.mjs` and `tools/build-site.mjs` (asset version bump only).

Local evidence on this head:

- The plan's ten rows pass the hardware import path (`tabValues` → `normalizeTab` → `componentProblems`) with `problems []`; on `main` they fail with `COMPONENT_CLASS "material" is not in the reviewed vocabulary`.
- `server` `npm test`: 602 pass, 0 fail.
- `tools/check-public.mjs`, `tools/check-csp.mjs` (0 problems), `tools/build-pages.mjs --check`: green. Anatomy and component-links tests: 15 pass.

## Next step that needs Codex

1. Review this compatibility head; after CI and merge, deploy the Worker (the Components validators run in the Worker import).
2. After the deploy, write the ten native rows from the committed plan and return the write receipt.

## Pending on this branch after checkpoint 1

- ID-scoped publication from the current native master: 28 Components (A78:AS105), 4 Software profiles, 6 Other Robots makers, 2 Simulators, maker metadata in `tools/components-makers.json`. CMP-TAC-005 / PX-6AX and the 77 existing components preserved.
- Six-block Components design (Perception & feedback; Hands & manipulation; Motion & transmission; Onboard compute; Energy & power; Materials & thermal interfaces), counts computed from data.
- After the receipt: the ten materials, bounded production import, web, API and MCP verification of all 50 records, screenshots and the delivery record.
