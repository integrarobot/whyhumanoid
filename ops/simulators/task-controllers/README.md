# Checked source-model task controllers

Updated: 2026-12-02. These are experimental simulations of the named open robot descriptions. They are not calibrated hardware twins or manufacturer performance certifications.

The five source robots now have separate motor controllers for walking with a four-wheel suitcase and walking to a floor object, reaching, grasping and lifting. Their original model packages remain unchanged. The robot base and object are free engine states; only source-capped joint motor efforts drive the robot. There is no root servo or object trajectory playback.

## Checked MuJoCo WebAssembly presets

| Source robot | Pickup payload | Pickup duration | Transport duration |
| --- | --- | --- | --- |
| H2, original 31-joint URDF | 0.6 kg | 20 s | 8 s |
| H1-2, full dexterous-hand description | 0.6 kg | 20 s | 8 s |
| R1, full 26-motor description | 0.2 kg | 20 s | 8 s |
| Luna, serial 27-joint HU_L04_01 description | 0.6 kg | 23 s | 16 s |
| Elf2, original 25-joint description | 0.6 kg | 18 s | 12 s |

All presets use floor friction 0.8, a 2 kg transport case and an 80 N ideal grip release threshold. Their walking commands are H2/H1-2/R1 0.5 m/s, Luna 0.6 m/s and Elf2 0.4 m/s. Commands are controller inputs; measured motion is reported separately.

Pickup requires more than 15 cm of actual horizontal robot motion during the initial walking phase, physical hand/end-effector contact, object lift above 30 cm for more than two seconds, a connected grip at the end, no measured fall and source motor effort caps. The five-second Luna balance recovery changes motor references without resetting the integrated state. Transport requires robot travel over 50 cm, case travel over 1 m, a connected handle at the end, final case tilt under 25 degrees, no measured fall and source effort caps. Every integration step is inspected; export samples are recorded at 50 Hz.

## Physical scope and explicit approximations

- Pickup uses an ideal native rigid gripper that activates only after an actual collision with the source hand, wrist, finger descendants or named forearm end. It preserves the measured relative transform and releases on overload. It does not simulate finger closure.
- Transport uses a native internal spring/damper at the hand and case handle. H2/H1-2/R1 use 80 N/m and 6 N s/m; Luna/Elf2 use 20 N/m and 2 N s/m. Both use a 0.5 m rest length. Reactions act on both bodies.
- R1 uses the sourced manufacturer RL armature profile of 0.01 kg m2 on its 24 policy motors, compiled into the model so derived inertial constants are consistent. The checked 0.6 kg pickup exceeds the ideal grip release threshold before lifting; it is a simulation result, not a hardware payload rating.
- Elf2 retains all source shapes for external contact and explicitly excludes three internally overlapping hip/waist gimbal pairs, following the matching manufacturer's simulation description. Luna uses its serial URDF rather than claiming the separate parallel-linkage model.
- H1-2 can exhibit transient finger speeds above source motor velocity ratings due to its collision description. Effort caps are enforced; these trials do not certify every hardware operating limit. Original inertias, mimic constraints and all physical finger bodies remain present.

Robot-specific derivations, network provenance, licences, failed experiments and reproduction are in the [Unitree notes](../unitree-controllers/README.md) and [Luna/Elf2 notes](../luna-elf-controllers/README.md). Original policy notices are also linked from the public experiment interface. G1 MuJoCo/Bullet checks are recorded separately under `../physical-control/` and `../physical-runtimes/`.

## Reproduce and inspect

```sh
node ops/simulators/task-controllers/check-fixtures.mjs --write
node --test tools/test-source-task-controllers.mjs tools/test-physical-lab-state.mjs
NODE_PATH=/path/to/node_modules node tools/verify-source-task-controllers.mjs --out /tmp/source-tasks-browser.json
```

The fixture checker runs every model/task in its own fresh WASM process, checks finite states, free bases, zero externally applied force arrays and source effort caps, and records the physical outcomes in `baselines.json`. SHA-256 values bind those outcomes to the executing controllers, references, neural tensors and compiler. The browser check executes the real UI, workers and engine; it also checks an overloaded R1 experiment instead of selecting a prerecorded result.

The UI restores the checked preset on model/engine/task selection. Edited conditions require a fresh world and are evaluated again. A configuration snapshot is captured before engine initialization; edits during loading cancel autoplay and cannot silently relabel an already built world. Manual stepping obeys the same duration and fall cutoffs as continuous execution. Dynamics probes apply the chosen PD gains to the actual initial pose and disable task grip coupling; probe completion never counts as task success.

The source files and runtime are local static assets. No paid compute service, personal-machine public endpoint or proprietary simulator access is used. Unconnected simulator engines and robots without reusable physical descriptions remain identified as unavailable.
