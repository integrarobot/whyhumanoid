# Simulators implementation handoff

## Ecosystem by goal, 16 December 2026

Four views, goal pathways, a chooser, layer comparison, recipes and recorded manipulation runs over the same records. Contract and verification: [ecosystem/README.md](ecosystem/README.md).

## Landing page and reviewed access, 14 December 2026

The full Asimov locomotion lab is the first interactive section on `/simulators/`, using the same source markup and runtime as its dedicated page. The engine library follows immediately. All catalogue entries have an explicit action, execution mode, prerequisites and official setup route in `tools/simulator-access-view.mjs`. Browser computation, recorded native output and provider environments remain distinct. The web presentation does not alter the master atlas or claim that all native engines are hosted here. Search and access filters are progressive enhancement; without JavaScript all links and profiles remain visible.

Physical and guided task labs are secondary details elements. `simulator-library.js` loads their modules only when opened; fragment links open the containing section, including older permanent anchors. Keep the dedicated Asimov page, historical labs, shared identity and existing access contracts. Test the actual published entry points, not just HTTP status: fresh state changes, resets, exports, replay scrubbing, filters, keyboard, mobile and no-WebGL recovery.

## Humanoid task laboratory, 2 December 2026

The main lab is generated from `tools/simulators/task-lab.html`. Its controller and measured object dynamics are in `simulators/assets/task-lab-core.js`; the Three.js UI is in `task-lab.js`. MuJoCo computes the suitcase's four wheel hinges and floor contact, or the pickup object's free body under a bounded hand coupling. Robot translation and joint motion are prescribed teaching motions: no dynamic humanoid plant, autonomous balance, finger contact or calibrated product model. The tow acts at the suitcase centre of mass, so handle torque is excluded. Success checks measured object position and, for transport, orientation.

The atlas generates a button per simulator. `task-engine-config.js` and `tools/task-engine-view.mjs` describe each workflow with explicit runtime limits; `task-engine-picker.js` switches panels and exports configuration plans. A plan is not a native input file, a solver result or a robot model. Robot visuals load lazily from the local CodePawl assets, retaining per-model attribution and licences. Their geometry and illustrative joints never change the dynamics. The independent model explorer is last on the page. Previous perturbation/contact/replay labs and their anchors remain under expandable additional experiments.

Run `node --test tools/test-task-lab.mjs tools/test-task-engines.mjs tools/test-robot-model-explorer.mjs` and the CSP checks before release. Browser evidence must additionally cover real engine execution, trace playback/export, failure cases, robot selection, keyboard, mobile and unavailable WebGL. Rebuild with `node tools/build-pages.mjs` and `node tools/build-site.mjs`.

User decision, 2026-11-30, Europe/Madrid. Give simulators a first-class free category on whyhumanoid.com, migrate them out of Software, research each selected system and offer authentic in-domain experiences wherever executable and licensed. Preserve the verified sources and old entry points. Product is in English.

## Experience

- The laboratory opens on an articulated Google DeepMind humanoid. A visitor sets a bounded lateral force and runs the official model on the actual MuJoCo WebAssembly engine. The camera shows compiled geometry. Height, torso tilt, contact count and engine time come from the engine. Joint pose hold is a simple proportional-damping controller. It is not a balance controller or product model. The second scene lets the visitor measure how friction and slope affect contact, with two runs plotted and raw outputs exportable.
- Newton's drop-and-slide scene is genuine data from Newton 1.1.0 / Warp 1.13.0 / XPBD on CPU. The prepared adapter fresh-runs only four allowlisted, short experiments. macOS and Linux Arm64 tests exercised health, successful computation, blocked unauthorized and malformed requests, and a concurrent request bound.
- Keep execution labels precise: runs in browser, fresh remote computation, recorded engine output, or provider environment. A replay always exposes the actual engine and version, solver, hardware, scene definition, units and recorded output. Frame rate from a browser or replay is not engine throughput.
- Publish engine dossiers that answer which physical systems, robot models, controls and sensors are supported, how the solver behaves, what inputs/outputs are usable, how it runs, and the practical constraints of setup, platform, licence and asset rights. Version and cite capability claims. Brief visitors on the missing evidence for applying a result to real robots. Fit the site's common navigation, wordmark, type scale and width while letting the lab UI use a dark control surface.
- Open a fair comparison only for the same physical question and aligned starting geometry, duration and units. Dynamic interaction, replay inspection and evidence links can share a results interface. Keep a coefficient-of-friction comparison separate from a published performance or fidelity ranking. Report solver friction mixing and contact handling if they differ. Do not compare the Newton level-floor drop as if it were the ramp result.
- GPU compute, per-user streaming, hosting spend and vendor licences need the applicable entitlement and approved recurring budgets. The existing GitHub Pages site does not execute native or long-lived simulation sessions. A Worker may broker bounded presets to an isolated runner. Engine workers should accept a fixed scenario ID and validated parameters, never arbitrary files, scripts or outbound URLs on a public endpoint. Start with a private CPU runner isolated from catalogue data, and keep experiment submission separate from the catalogue API.

## Master cutover on 30 November 2026

The native Simulators tab now contains twelve simulator records and two related resources. The former fifteen Software rows and their exact enrichment values are preserved on the destination records. Four legacy members that are still software were retained in the Software list. The Software source has 132 canonical entries, 135 memberships and eight versioned profiles. The three older simulator reviews and their comparison continue under Simulators.

Generate the atlas from the same verified workbook export used for Software. Run `node tools/export-simulators.mjs --from <workbook.json>` and the existing scoped Software export. Verify both with `--check --from <workbook.json>` before rebuilding the site. Simulators is published as the source-linked static atlas. Use the existing Software-only Worker import to update the legacy Software table after release. The MCP Worker separately needs the atlas registration in this change.

## Projection and migrations

1. Re-read the current main and deployed website. Use a feature branch, preserve in-flight PRs, run CI and verify the release independently. Preview artifacts in this handoff use only public sources and original experiments.
2. Establish optional reader and backend support for a separate `Simulators` source before moving any master data. Get a dry-run import with exact legacy matches, aliases, validated engine profiles and all supporting URLs. Do not write or remove Software rows before the new reader is compatible and the native sheet write receipt is available.
3. Maintain stable `sim_*` IDs, original Software lookup aliases, canonical sources, explicit types (engine, simulation platform, engineering/robot-specific and research environment) and availability/evidence fields. Dossiers need a relation to the engine underneath when relevant. Use aliases and redirects for Isaac Sim, Genesis and Gazebo profiles and the old Isaac Sim vs Genesis comparison. Preserve evaluative context and every retained non-engine row. Leave Genesis company records in Software.
4. Add the free Simulators nav item after Software, a homepage card, stable per-engine paths, agent discovery, API/MCP, search and sitemap. Keep Software's distinct identity. Verify the master, site and backend separately. Do not use names, descriptions containing “simulation”, or general directories as identity keys.
5. Use engine vendor rights by product. NVIDIA's Isaac Sim licence FAQ explicitly requires NVIDIA AI Enterprise to stream live Isaac Sim / Omniverse Kit to third parties. Confirm entitlement before deploying a third-party stream. ABB RobotStudio, Simulink and Lucky Engine also need verified delivery rights for operator/visitor access to the actual software. Use their own real-engine output or official authorised workflow when permitted, labelled appropriately.

## Verification gates

- Live browser: initial engine acquisition and error messages, first render, native geometry and telemetry changes, reset, updated input changing measured output, trace load and scrub, keyboard, export replay, and 320/390/768/1440 px layout.
- Native engines: exact executable/image versions, latest tested platform, deterministic or tolerance-based repeat, plausible contact and distinct input conditions, tested endpoint bounds, successful production requests before labelling fresh execution as available.
- Migration: lossless exact identity reconciliation, mapped old URLs and IDs, launch links, visible availability labels, navigation, mobile, canonical URLs, searchable public catalogue, API/MCP/CLI and rollback records.
- No duplicate engine or misplaced rows. No implication of vendor endorsement or of a technical validation that is still pending. Private workbook location and runtime credentials do not belong in Git.
