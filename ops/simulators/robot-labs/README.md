# Versioned robot experiments

Updated: 2026-12-14. First case: [Asimov 1](https://whyhumanoid.com/simulators/labs/asimov-1/).

The engine catalogue, source robot, policy and experiment are separate objects. The curated `data/simulators/robot-labs.json` registers executable fixtures, not a second robot catalogue. It does not create robot records, change catalogue IDs or change the Simulators master table or access rules.

## First fixture

The source MJCF and meshes are copied unchanged from `asimovinc/asimov-1@35ae7b3581ce36762bfddb00b8fc5e7c957ee7fa`, the model pinned by the official viewer and Cyclotron. That research model has 23 controlled body joints, a fixed neck, and a summed model mass of 32.2249129654972 kg. The current hardware documentation says 25 powered joints and nominally 35 kg. The separate SimReady USD card reports approximately 35.525 kg in authored bodies. These are different descriptions and must never be silently normalised.

Two policies are pinned by Hugging Face commit, with YAML artifacts, deployment metadata and original ONNX hashes:

| Policy | Revision | Interface |
| --- | --- | --- |
| Menlo/asimov1-locomotion-26-09-24 | 0f4605a0077fc3b10c05f8297f3a484c555f2e5c | 78 observations, 23 body actions |
| Menlo/asimov1-locomotion-26-10-17-upper-body-blind | c6c85e6c9c7639c9050e94f10b6e0433383dfafa | 45 observations, 12 leg actions; the other 11 body joints held by PD |

The ONNX Gemm/Elu network is exported as float32 weights and evaluated numerically in JavaScript. Independent ONNX Runtime vectors check the export. This does not train a policy. The runtime verifies the SHA-256 of every loaded source, controller config and weight file. Source bodies, frames, inertias and geometry are preserved. An in-memory overlay supplies torque motors and training armatures. Training YAML supplies the observation order, default pose, PD gains, effort limits, scales and ankle-roll target clipping. There is no kinematic animation of the free base.

Physics uses the existing MuJoCo 4.0.1 WASM runtime at 5 ms, with 50 Hz policy inference. We use a fixed two-physics-step actuator delay, zero observation delay and no noise. All contact sliding-friction values are an experiment input. This is a declared sim-to-sim exploration, not a reproduction of Isaac Lab training or official benchmark scores. Original ONNX metadata marks the training robot check unchecked and code state missing. Do not claim a verified match to the training model.

The 65-test official benchmark has its own seeds, repeats, terrain, noise, delays, scores and protocol revision. Interactive exports are local experiments, not submissions to that benchmark. A finite standing run is not hardware validation or proof of task capability. Failed commands and falls remain in exported measurements.

## Adding another robot gradually

1. Establish the exact model/configuration and canonical catalogue identity. Archive its original sources with revision, retrieval date and SHA-256. Confirm rights for model, geometry, controller weights and code independently.
2. Provide source collision geometry, masses, positive inertias, frame conventions, limits, floating-base mapping and a compatible controller. A visual mesh alone can enter a model explorer, not the physical experiment registry.
3. Keep a versioned manifest beside the assets. The locomotion loader supports reviewed free-base MJCF fixtures without pre-existing actuators; a different actuation or observation interface requires an explicit adapter and tests. It is not a universal URDF importer.
4. Check observations and action processing against the source policy. Export only a supported network graph; refuse a new operation rather than guessing it. Compare numerical inference with the original runtime over independent vectors and measured states.
5. Execute baseline, changed-condition and failing cases in the real engine. Check torque limits, actual base response, command effectiveness, reset, pause, hashes, export and browser/device fallback. Distinguish dynamic stability from task completion and real-world results.
6. Add one reviewed registry entry and the generated lab page. Reuse shared branding, source guide, viewport and record format. Keep future candidates outside the executable registry until verified.

## Opening the experiment

The Asimov lab loads its approximately 45 MB model and controller automatically on entry. The viewport shows the current loading phase, then the paused robot preview. Physics starts only after Run policy. Policy and friction settings are locked during loading; changing them afterwards requires reloading the fixture. A failed load displays its error and a Retry loading action in the viewport. The source guide remains available without JavaScript.

## Rebuild and verification

`export-asimov.py --sources /path/to/archived-sources --stage /path/to/staging --vectors /tmp/onnx-reference.json` regenerates the first fixture from the documented source layout. It reads YAML safely as data; Python-specific tags are never imported or executed. Required authoring packages: NumPy, ONNX, ONNX Runtime and PyYAML. They are unnecessary in the browser or CI.

Build with `node tools/build-pages.mjs`. Check distributed bytes, observation/action mappings and independent ONNX vectors with `node --test tools/test-locomotion.mjs tools/test-locomotion-world.mjs`. Run fresh WASM dynamics and responsive browser checks under the deployed CSP with `node tools/verify-locomotion.mjs [--base URL] [--out JSON] [--shots DIR]`.

This static simulation release does not require a Worker, D1 import, paid compute, telemetry uploads or catalogue master write. The registry and source guide are publicly readable; the existing simulator-engine atlas is unchanged.
