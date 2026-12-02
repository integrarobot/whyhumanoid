# Luna and Elf2 source task controllers

Updated: 2026-12-02. Status: locally checked candidate. This document does not establish PR merge, deployment or production verification.

These experimental controllers drive the actual articulated source models with bounded joint torques. MuJoCo integrates the free robot base, free task object and contacts. Scratch inverse-kinematics configurations and stored root references are planning evidence, never prescribed live poses. No root servo, mocap body, applied root force, velocity reset or object trajectory drives either task.

## Checked MuJoCo WebAssembly fixtures

Each check runs MuJoCo 4.0.1 WebAssembly in a separate Node process. The shared `createSourceTaskWorld` adapter is checked independently by `check-integrated-world.mjs` and the consolidated [ten-preset fixture suite](../task-controllers/README.md). These receipts establish the specified simulation fixtures, not hardware performance, general controller robustness or a browser rendering result.

| Source robot | Task | Duration | Measured result | Grip and stability |
| --- | --- | --- | --- | --- |
| Luna, serial HU_L04_01 URDF, 27 moving joints | Walk and pick up | 23 s | Approach 1.03926 m in the initial 2.45 s; lift 0.47778 m; above 0.30 m for the final 5.674 s | Real wrist contact at 13.237 s; maximum ideal-grip force 51.711 N; grip connected at end; no fall |
| Elf2, elf2_dof25 URDF, 25 moving joints | Walk and pick up | 18 s | Approach 0.36545 m in the initial 2.45 s; lift 0.46603 m; above 0.30 m for the final 4.854 s | Real forearm-end contact at 9.230 s; maximum ideal-grip force 24.899 N; grip connected at end; no fall |
| Luna | Transport | 16 s | Maximum case travel 1.8102 m; final tilt 0.00114 degrees | Handle connected; maximum force 7.141 N; no fall |
| Elf2 | Transport | 12 s | Maximum case travel 2.7390 m; final tilt 0.02680 degrees | Handle connected; maximum force 2.855 N; no fall |

Pickup uses a 0.6 kg, 0.18 m cube, floor friction 0.8 and a 1 ms integration step. The initial cube centres are `[1.21928993, -0.47068560, 0.095]` for Luna and `[0.66622863, -0.56710446, 0.095]` for Elf2. These placements are obtained from the measured settled walking states so the robot actually walks towards the object. Transport uses the explicit 2 kg, four-wheel task case initially at `[-0.55, -0.30, 0.36]`, the same friction and a 1 ms step. Outcomes sample every integration step and source motor caps remain enforced. Settings outside these fixtures are new experiments and can fail. The effort checks do not certify every source motor velocity rating or other hardware operating limit. These Luna/Elf2 task results apply to MuJoCo; a Bullet dynamics probe is not a checked task controller.

Luna walks for 2 s and commands zero velocity for 0.45 s. A further 5 s motor-control recovery moves to an authored standing joint posture and lets balance settle. The reaching controller then uses scratch IK planned from the measured state at 7.45 s. Elf2 hands over at 2.45 s, blends motor torques for 0.3 s and stands for 2 s before reaching. Neither handoff writes actual positions or velocities. The initial neural-walking window alone exceeds the 0.15 m approach criterion for both robots.

The static 13 s pickup descriptors remain as reproducible component tests. They are not the complete walking-and-pickup fixture used by the main task world.

## Controllers and source choices

`physical-luna-elf-control.js` implements authored whole-body reference control: offline scratch IK holds foot poses and robot centre of mass while reaching. A minimum-norm virtual support wrench solves the six unactuated gravity equations. It only calculates joint feedforward; that virtual wrench is never applied to a live body. The full source mass-matrix stable PD controller produces bounded motor torques. Elf2 also uses a hip strategy because its source ankle-roll torque cap is 6 N m. The left arm can counterbalance; planning metadata reports the right-hand residual separately from free left-hand drift.

`physical-luna-elf-control-hybrid.js` combines actual neural walking, torque blending, balance recovery where needed, and the measured-state reach references. `physical-luna-elf-control-walk.js` transfers these attributed walking policies:

- Luna uses the [NVIDIA Agile H2 velocity policy](https://huggingface.co/nvidia/agile_wbc_unitree_h2/tree/222da1dfecdb708fb77a64096451ce162feec2da). Its pickup approach uses matching named hip coordinates: both robots' hip-pitch axes are oblique by 30 degrees after the original joint-origin transforms. Missing H2 wrist observations are zero and create no physical joints. The checked approach gain is 1.0 at a 0.6 m/s command. The separately checked transport fixture retains an empirical pitch/yaw observation-and-target mixture, with gain 1.1 at 0.6 m/s. Those mixture coefficients are transfer parameters, not an exact coordinate conversion. Neither is a Luna-trained manufacturer policy.
- Elf2 uses the [SpacemiT R1 policy](https://github.com/spacemit-robotics/humanoid_unitree_r1/tree/4c03fd3f8588699ca065aa0ae9f640667b190ec4). R1 has an oblique 25-degree hip-pitch axis and a different joint order. Exact rotation composition/decomposition maps its three coordinates to the Elf2 yaw-roll-pitch chain and back. The elbow zero offset follows the sourced R1 forearm vector. Orthogonal R1 wrist-roll outputs are not assigned to Elf2 forearm-yaw joints; those real motors and the extra waist-pitch motor hold zero. Its checked gain is 1.5 at 0.4 m/s, using stable PD.

No rotor inertia is added to either checked Elf2 task. Its original MJCF declares a 0.01 kg m2 rotor inertia; separate trials retain that provenance but do not define the passing fixture.

[Luna's source description](https://github.com/limxdynamics/luna-description/tree/e49a9a800409411a956cee4afbed82346061e7cf) is Apache-2.0. This lab uses its 27-joint serial URDF, not the separate parallel-linkage MJCF. [Elf2's source model](https://github.com/bxirobotics/robot_descriptions/tree/a190d0f428b30ab92fa578f60085003691e3053d/elf2_dof25) is Apache-2.0. Model licences and notices remain beside the original packages; network licences and descriptors remain in `simulators/assets/physical-unitree-control/`.

The [Luna BeyondMimic package](https://github.com/limxdynamics/luna-beyondmimic) was inspected: it targets the closed-loop configuration and distributes no trained checkpoint. Historical [Elf2 controller commit e118afac](https://github.com/bxirobotics/bxi_controller_ros2/tree/e118afac1f0020d67ec88fe8d41c186668baf14e) contains a policy, but its package licence is an unresolved `TODO`. Those historical Elf2 weights are not packaged or used here.

## Contacts and grip approximation

Elf2 requires three internal assembly collision exclusions: `l_hip_z_link` with `l_hip_y_link`, `r_hip_z_link` with `r_hip_y_link`, and `waist_z_link` with `waist_y_link`. Their convex hulls penetrate by approximately 24 to 30 mm in the nominal URDF pose. The matching [manufacturer MJCF](https://github.com/bxirobotics/robot_descriptions/blob/a190d0f428b30ab92fa578f60085003691e3053d/elf2_dof25/xml/elf2_dof25.xml) disables contact on these gimbal shells. The explicit lab conversion excludes only the three internal pairs and retains all source collision shapes for external contact. The descriptors retain the source file hash and scope. This is a documented contact-filter conversion, not measured hardware collision calibration.

Pickup activates an ideal rigid grip only after a real engine collision with the source wrist or forearm-end body. The internal constraint preserves the measured relative transform at contact, reacts on both bodies and releases above an 80 N translation-force limit. Luna uses `right_wrist_yaw_link`; Elf2 uses `r_elb_z_link`, explicitly its forearm-end collision cylinder. Neither task simulates finger closure.

Transport uses an ideal compliant handle connection, 20 N/m stiffness, 2 N s/m damping, 0.5 m rest length and an 80 N release limit. A stiffer 80 N/m test tipped the case. The delivered profile is an experiment parameter, not a calibrated hand specification. The case moves through its free body, wheel joints, contacts and internal handle reactions.

## Reproduce

Run from the repository root, one process per world:

```sh
node ops/simulators/luna-elf-controllers/check-hybrid-wasm.mjs limx_luna
node ops/simulators/luna-elf-controllers/check-hybrid-wasm.mjs bxi_elf2
node ops/simulators/luna-elf-controllers/check-transport-wasm.mjs limx_luna
node ops/simulators/luna-elf-controllers/check-transport-wasm.mjs bxi_elf2
node ops/simulators/luna-elf-controllers/check-integrated-world.mjs limx_luna pickup
node ops/simulators/luna-elf-controllers/check-integrated-world.mjs bxi_elf2 pickup
```

Evidence defaults to `outputs/simulators-task-controllers-2026-12-02/luna-elf/` in the project outside the worktree. `WH_CONTROL_OUTPUT` overrides this location. The `*-wasm-hybrid-pickup.json` receipts include the live approach checkpoint and trajectory; transport receipts include the free case and handle measurements. Failed tuning evidence is retained in the evidence directory, separate from packaged descriptors.

To regenerate a reach plan, first run `prepare-scenes.mjs`. Python requires MuJoCo 4.0.1, NumPy and SciPy. With the current checked descriptors, `check-hybrid-wasm.mjs limx_luna --recovery-seed` records Luna's actual settled state, `approach-plan.py limx_luna --recovery` calculates scratch references, and `export-approach-spec.py limx_luna --recovery` exports those references. Elf2's equivalent seed is produced by `approach-seed.mjs bxi_elf2`, followed by the two Python commands without `--recovery`. The exporter keeps explicitly authored timings and gains; it does not replace them with a fitted state trajectory. Re-run the physical checks after any regeneration.

`source_model.py`, `ik.py` and `task-trial.py` preserve native standing/static-pickup experiments. `agile-transfer.py` and `r1-transfer.py` additionally need ONNX Runtime and the pinned original policy assets archived by the Unitree audit. Native and WebAssembly trajectories can diverge under transferred policy feedback: Luna's native gain-0.9 transport trial passes, but the same gain falls in WebAssembly; native gain 1.1 remains upright but misses 1 m travel. The checked WebAssembly gain-1.1 fixture passes. None of those outcomes is relabelled as evidence for another engine or configuration.

WASM `data.contact` returns an owning native vector copy. `readNativeContacts` disposes both its entry wrappers and vector; repeated getter access without freeing both allocations can exhaust the engine heap.
