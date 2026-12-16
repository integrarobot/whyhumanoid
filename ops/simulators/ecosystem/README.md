# Simulators ecosystem (WH-SIMULATORS-ECOSYSTEM-20261216-01)

Javier approved it on 16 December 2026: Claude implements, Codex reviews. `/simulators/` becomes a catalogue and experimentation space organised by goal, with four views over the same records: **Try a lab**, **Find your setup**, **Explore tools** and **Build your own**. Nothing that existed before is removed. That covers the 21 profiles, the 2 resources, the 13 workbench adapters, the builder releases, the GLB explorer, the Isaac Sim vs Genesis comparison, RoboBuilder, every old URL and fragment, and G1 shown before Asimov.

## Sources and generation

- `data/simulators/atlas.json` is the master projection (`tools/export-simulators.mjs --from <export>`). Its `ecosystem` field is built from the reviewed registry `tools/simulators/ecosystem.json` by `tools/simulators-ecosystem.mjs` (`--check` in CI). The public JSON `/data/simulators/atlas.json` and MCP `get_atlas name=simulators` (which reads that same published file) carry it, so the ecosystem reaches agents without a Worker deploy. There is no `/v1/atlases/simulators` HTTP route.
- The eight new identities and the ManiSkill run mode come from the master. They are written natively by Codex through plan `ops/weekly-update/plans/WP-20261216-simulators-ecosystem-01.json`, never by rebuilding the tab.
- Views: `tools/simulators-ecosystem-view.mjs`, assembled by `tools/simulators-view.mjs` and `tools/build-pages.mjs`. Progressive enhancement: `simulators/assets/simulator-ecosystem.js`. Without JavaScript, every experience, route, pathway and recipe stays listed.

## Registry rules (enforced by the validator)

- Every atlas record has roles, goals and a layer sentence. Roles, goals, semantic kinds, access modes, relation kinds, robot classes, devices and systems come from closed vocabularies.
- Relations are typed: built-on, backend-option, models-for, implementation-of, tested-configuration, succeeded-by, contrasted-in. Each has a version scope and an https source with a locator. A relation is not compatibility beyond its scope.
- Semantic kind (what the experience computes) and access mode (where it runs) are separate. Review dates and test dates are separate.
- Each route has exactly one of an internal path or an https URL. Internal paths must exist, and so must their fragments. Install routes name the OS and the GPU requirement.
- Each workbench adapter maps to exactly one experience. Every goal has a pathway. No curated experience is orphaned, and every catalogue record takes part in an experience or a pathway.
- A tested recipe has a test date and observed output. A recipe that was not executed has no test date and names its blocker. Recorded output is never titled live.
- The chooser explains matches and unmet requirements. It never scores or ranks. The layer comparison distinguishes complementary layers, candidate alternatives, different roles and different jobs, and names no winner.

## Runs (receipts in `run-receipts-2026-12-16.json`)

- Recorded on CPU and replayed in `/simulators/labs/manipulation-runs/` (adapter `manipulation`, the 14th workbench profile): robosuite 1.5.2 Lift (MuJoCo 3.3.0) and ManiSkill 3.0.1 PickCube-v1 (SAPIEN, PhysX CPU). Each has six presets (3 seeds × nominal or high grasp), byte-identical reruns, and scripts and hashes in the receipts. `successStep`, `successAtEnd` and `successFrames` are kept apart. The two frameworks are not ranked against each other.
- Tested as recipes: gym-pybullet-drones (pinned commit) and dm_control.
- Not executed, with the blocker recorded: RoboCasa (about 10 GB of assets), Isaac Lab (needs an NVIDIA GPU), MuJoCo Playground, Menagerie, Drake and Webots.
- No new spending: no hosting, GPU, licences or credits.

## Open input links

Links 1, 2 and 6 of the original request are unresolved and link 4 is ambiguous (`inputLinks` in the registry). No destination is invented. When Javier identifies them, add them as reviewed relations or experiences.

## Verification

`node tools/simulators-ecosystem.mjs --check`, `node --no-warnings --test tools/test-simulators-ecosystem.mjs tools/test-task-engines.mjs` and `node tools/verify-simulators-ecosystem.mjs [--base <url>]`. The last one runs in a real browser under the published CSP at 320, 390, 768, 1280, 1366 and 1440 px, by keyboard and without JavaScript. Also run the existing `verify-simulator-workbench.mjs` (14 adapters, G1 within the first screen), `verify-simulator-builder.mjs` and `verify-palletizing.mjs`.
