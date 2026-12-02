# Source Unitree task controllers

Updated: 2026-12-02. These are experimental controllers on articulated research descriptions. They are not calibrated hardware twins or manufacturer task certifications.

## Checked configurations

| Robot source | Walking controller | Full physical model | Pickup payload |
| --- | --- | --- | --- |
| Unitree H2 | NVIDIA Agile H2 Plus, 14 leg/waist outputs and 31 measured joint inputs | The existing H2 open-chain URDF, 31 actuated joints, 75.5874563 kg | 0.6 kg |
| Unitree H1-2 | Official Unitree recurrent policy, 12 leg outputs | The existing dexterous-hand URDF, 51 moving joints including mimic joints, 39 motors, 67.3675873 kg | 0.6 kg |
| Unitree R1 | SpacemiT/Unitree RL walking policy, 24 outputs | The existing R1 URDF, 26 motors including the head, 29.13788877 kg | 0.2 kg |

H2 Plus and H2 are distinct source names. The H2 network is a measured transfer to the named H2 URDF, not a relabelled Plus model. H1-2 includes the complete physical hands and R1 retains its physical head; neither is replaced by a reduced walking model.

The robot descriptions remain pinned to `unitreerobotics/unitree_ros` commit `de7f712acbe0b9dde77ca4e1c35183396c2a9b82`. Mass, full inertia, frames, geometry and joint bounds come from the corresponding manifest. R1 additionally compiles 0.01 kg m² joint armature into the XML on the 24 policy motors, taken from the manufacturer's [R1 RL simulation configuration](https://github.com/unitreerobotics/unitree_rl_mjlab/blob/f954f6e28d214153a340e43e475853cbcc16df88/src/assets/robots/unitree_r1/r1_constants.py). This is a declared simulation profile, not a measured hardware rotor parameter. Source URDF files are not changed.

## Task control and physical scope

Transport uses a 2 kg case with four native wheel joints. A bilateral spatial spring joins the physical hand/wrist and handle: stiffness 80 N/m, damping 6 Ns/m, rest length 0.5 m. Both bodies receive the native reaction, including moment from the point of application. This is an ideal compliant connector; finger closure is not simulated. H1-2 holds its right shoulder pitch at 0.7 rad while the leg policy walks. H2's transport profile limits requested motor targets to the source joint range. Its pickup profile preserves the original graph-clipped neural targets, which may lie beyond a physical end-stop; actual joint bounds are still enforced by native constraints and motor torque remains source-capped. Applying the additional target limiter to pickup changes the policy and made its walking-to-reaching transition fall.

Pickup begins with two seconds of neural walking and one second of braking. A whole-body planner then supplies **joint motor targets** for reaching, gripping and lifting. The planner uses a scratch model to solve foot pose, centre-of-mass position and hand position. Stored planner root poses are never played back into the integrated robot. The live controller uses COM feedback on ankle targets, minimum-norm inverse-static support compensation and implicit joint PD:

- Floating-base gravity balance: solve `J_rootᵀ f = bias_root`, then `G_act = bias_act − J_actᵀ f`. The solved support forces are an intermediate controller calculation, never applied as hidden forces.
- Stable PD: solve `(M + dt Kd) a = −bias + P + D + G + constraint`, then command `tau = P + D − dt Kd a + G`.
- Leg/waist gains are 500/30, arm gains 150/10, finger gains 10/1. Motor torques are capped by the source effort bounds. Neural walking retains the relevant source gains; H1-2 finger holding uses implicit PD to avoid unnecessary explicit high-gain motor instability.

A native weld closes only after an actual object contact with the specified source hand/wrist, or its physical finger descendants for H1-2. It preserves the measured relative transform. The gripper releases above its configured force, 80 N in these checks. This is an **ideal gripper**, not validated finger mechanics. Force and moment are recovered from the equality-only generalized object wrench with `mj_mulJacTVec`, rather than treating rotational constraint multipliers as newton-metres directly.

After initialization, controllers never write the live `qpos`, `qvel`, root trajectory, mocap state, `xfrc_applied` or `qfrc_applied`. The MuJoCo source world integrates all robot and object motion at 1 ms. Collision shape convexification and source description gaps remain those of the existing physical manifest.

Velocity ratings are audited, not enforced by teleporting or clamping velocity. Commands that accelerate a motor above its rating are suppressed in the H1-2/R1 task world. Contact and joint-limit impulses can still exceed those ratings. The H1-2 description has initial thumb/base convex-hull overlap and exhibits substantial transient finger and ankle overspeed; The earlier R1 post-compilation armature experiment had a brief head-yaw overspeed; the corrected compiled-profile receipts have none. These trials satisfy the stated task and effort tests, **not all hardware operating ratings**. The output receipts retain every exceeded velocity rating.

## Fresh WASM evidence

All rows use friction 0.8, a 0.5 m/s walking command, no randomization, native free joints, no mocap, zero externally applied force arrays and source-capped actuator efforts. Receipts in this directory are fresh computations, not recordings used to drive a scene.

| Robot | Transport: case travel / final tilt | Pickup: maximum lift / approach travel | Maximum pickup grip force |
| --- | --- | --- | --- |
| H2 | 2.504 m / 18.72° | 0.810 m / over 0.5 m | 77.25 N |
| H1-2 | 2.714 m / 0.36° | 1.031 m / 0.710 m | 6.30 N |
| R1 | 3.461 m / 0.01° | 0.427 m / 0.879 m | 43.86 N |

Transport runs last eight seconds; pickup runs last twenty seconds. All six default trials finish with no measured fall. The pickup receipts show actual hand contacts before coupling. The checks report no measured root, torso or head floor support; H1-2/R1 receipts also retain every floor-contact body. The case may also contact the moving robot; these are retained as physical contacts.

The current R1 **0.6 kg, 80 N release** pickup is a checked failure: it releases at 86.30 N before lifting. The checked default is 0.2 kg and an 80 N release threshold; it holds the raised object for 6.485 seconds. This payload limit must stay visible; changing mass does not select a prerecorded result. Inspect `r1-pickup-mass-.6-wasm.json`.

## Reproduction

Run from the repository root with Node 24 or compatible:

```sh
node ops/simulators/unitree-controllers/check-h2-network.mjs
node ops/simulators/unitree-controllers/check-other-networks.mjs
node ops/simulators/unitree-controllers/check-h2-task.mjs transport
node ops/simulators/unitree-controllers/check-h2-task.mjs pickup
node ops/simulators/unitree-controllers/check-unitree-task.mjs h1_2 transport
node ops/simulators/unitree-controllers/check-unitree-task.mjs h1_2 pickup
node ops/simulators/unitree-controllers/check-unitree-task.mjs r1 transport
node ops/simulators/unitree-controllers/check-unitree-task.mjs r1 pickup
node ops/simulators/unitree-controllers/check-unitree-task.mjs r1 pickup .6
```

Independent native inference parity covers three chained fixtures per network, including H1-2 recurrent hidden/cell state. Maximum absolute error: H2 `3.28e-7`, H1-2 `2.39e-7`, R1 `8.35e-7`. Full dynamics outcomes can differ between CPU and WASM even when network inference matches; the table uses the executing WASM result.

Native Python reference generation needs Python 3.12, MuJoCo 4.0.1, NumPy, SciPy, PyTorch 2.8, PyYAML, ONNX and ONNX Runtime. The scripts use the project-local `outputs/simulators-real-physics-2026-12-02/` upstream checkouts and write research receipts to `outputs/simulators-task-controllers-2026-12-02/unitree/`. They never alter upstream source copies. `h2-approach-pickup.py` reproduces H2 planning and its trial. `other-approach-pickup.py h1_2` generates the H1-2 reference and accepts `--run` for its native prototype. R1 is now generated exclusively by `capture-r1-seed.mjs` followed by `plan-r1-from-wasm.py`: the capture saves exact initial and 3-second WASM qpos/qvel, the XML after armature injection, and all mesh bytes and hashes. The Python planner reads this captured state, rather than a Torch/native walking seed. It changes actuator references only; live root poses are never replayed. R1 recompilation is essential: changing `dof_armature` after model creation leaves derived constants stale. The source-model task test then verifies the actual integrated WASM result. The static pickup scripts are retained as reproducible controller-development regressions.

The checked JS entry points are `createSourceTaskWorld({modelId:'unitree_h2', ...})` and `createUnitreeTaskWorld({robotId:'h1_2'|'r1', ...})`. `probeStep` holds initial joint targets without a task policy; it must not be reported as a successful task controller.

## Provenance and rights

- [NVIDIA Agile H2 model](https://huggingface.co/nvidia/agile_wbc_unitree_h2/tree/222da1dfecdb708fb77a64096451ce162feec2da), commit `222da1dfecdb708fb77a64096451ce162feec2da`, NVIDIA Open Model License. Original licence and notice accompany the exported tensors.
- [Official Unitree RL Gym](https://github.com/unitreerobotics/unitree_rl_gym/tree/276801e46c5d433564f24658bac64f254b7d2d4b), commit `276801e46c5d433564f24658bac64f254b7d2d4b`, `deploy/pre_train/h1_2/motion.pt`, BSD-3-Clause. The licence is retained.
- [SpacemiT R1 component](https://github.com/spacemit-robotics/humanoid_unitree_r1/tree/4c03fd3f8588699ca065aa0ae9f640667b190ec4), Apache-2.0, with its exact [published policy download](https://archive.spacemit.com/spacemit-ai/model_zoo/rl/humanoid_unitree_r1/motion/policy.onnx). The component describes bundled RL policy resources and publishes this URL; its NOTICE credits Unitree RL mjlab. No separate per-policy licence or restriction was found in the repository or public archive. The repository licence, NOTICE and README are retained; this licence basis is recorded explicitly in the policy descriptor.

`export-h2-agile.py` and `export-other-unitree.py` only extract existing weights; they do not train a policy. `export-task-references.py` and `export-approach-references.py` retain source joint naming and initialization metadata. Byte SHA-256 values for every neural descriptor, tensor file and selected task reference are recorded in [artifact-hashes.json](artifact-hashes.json).
