# Physical G1 controller contract

The G1 task world uses the pinned LSY/TUM 29-actuator MJCF and exported policies. These are fresh simulations, not kinematic playback. `physical-controllers.js` writes only `data.ctrl`; `physical-g1.js` places the declared initial conditions once, before the first integration step.

## Runtime

```js
const world = await createG1World({
  mode: 'pickup', // or 'transport'
  settings: { mass: .6, friction: .6 },
  progress: showStatus,
});
// One call integrates one 1 ms physics step. The controller updates its policy at 50 Hz.
const frame = world.step();
world.dispose();
```

The returned world includes `engine`, `model`, `data`, `geometry`, `manifest`, `metadata`, `timestep`, `snapshot()` and `step()`. Render compiled geometry using the returned geometry descriptors and frame geom poses; do not animate a skin independently.

Pickup uses a 64×48 fresh metric raycast image, matched to the source camera and its near clipping plane. The CNN's action is a residual on joint PD targets. The reference supplies motor targets and observations; no root or object trajectory is imposed. The object starts at the documented source placement and defaults to 0.6 kg. The source sequence lifts, carries and places the box over 9.9 seconds. Hand-object contact is solved from the two rigid palms; finger closure is absent.

Transport uses the matching full-body locomotion MLP. A dynamic 2 kg case with four wheel joints starts behind a reachable palm point, with wheel axes aligned to the robot's initial heading. A spatial tendon connects that palm point to the handle: 80 N/m stiffness, 6 Ns/m damping and 0.5 m rest length. All tendon reactions act internally on both robot and case. This is an ideal compliant grip approximation, not simulated finger closure. No world-body or centre-of-mass pulling force drives the task.

## Provenance

Policy and model source: `learnsyslab/g1-mocap-free-box-locomanipulation`, commit `9c0213de26f92fa924fbf69497fc701f750b394c`. Every source model asset has a SHA-256 in `physical-models/g1_box/manifest.json`; exported binary policy tensors have SHA-256 checks in the adjacent JSON descriptors. Preserve the licence and notice files next to both model and controller data.

The source calls the model dummyhands, while the pinned MJCF contains rigid rubber-hand mesh geometry and CoACD collision hulls. Label this research configuration explicitly; do not substitute it for another G1 variant or call it Dex3.

## Verification

The same prototype was executed with MuJoCo 4.0.1 CPU and WebAssembly. Both tasks are tested on actual robot dynamics, motor limits and contacts. Check that `qpos` is not written during stepping, `nmocap` is zero, root joints remain free, and `qfrc_applied` / `xfrc_applied` stay zero. Object motion must come from contact or an internal connector, with the corresponding reaction on the robot.

Do not infer a fall from torso inclination alone: the learned pickup deliberately bends forward. Use pelvis collapse or torso/head contact with the floor, and report a failed task separately from a fall.

Changing a task parameter requires a fresh integration. The trained controller has a limited domain; a changed mass, friction or placement can fail and must not be relabelled as successful. A fixed-base arm test is a separate capability from walking balance and mobile manipulation.

## Bullet transfer

`createG1BulletWorld()` in `physical-g1-bullet.js` implements the same high-level API. Its source MJCF is compiled once to preserve body masses, principal inertias, frame transforms, joint limits and original mesh geometry. The initialized source compiler is disposed before stepping. During the rollout, Bullet supplies all body poses, joint positions/rates, gyro observations, contacts and camera raycasts. There is no MuJoCo integration or reference-pose playback in that loop.

The Bullet controller consumes the same float32 policy weights and performs the same observation history, quaternion conventions, reference alignment, neural inference, joint-target range clamp and source-bounded PD effort calculation. The runtime applies motor torques and their reactions to the linked physical bodies. Transport uses its bilateral point-spring implementation at the palm and handle, including moments about each centre of mass. It releases the ideal connector when the requested force limit is exceeded. Pickup has no auxiliary grasp force or coupling.

The current Bullet conversion **fails both task transfers**. It falls before grasping the box or completing wheeled transport. A box displaced by the falling robot is not a successful pickup. The UI stops the motor-policy attempt 150 ms after a measured fall, reports failure and preserves the measured output. The absence of scalar MuJoCo rotor armature in the maximal-coordinate Bullet representation, different contact/constraint solvers and collision-ray perception are documented conversion gaps. The evidence does not establish one of these as the sole cause.

The initial-angle probe is separate: `world.probeStep({kp:60,kd:3})` runs only physical joint PD on the initialized angles, with no neural policy or depth inference. It is not a balance controller. A new task or parameter configuration should create a new world rather than transplanting the state of a prior attempt.

## Reproduction and evidence

All commands below run from the repository root and use its committed local WASM engines. They need no paid runner or external model API.

```sh
# Exported NN action values versus independent original TorchScript fixtures.
node ops/simulators/physical-control/check-network.mjs

# Same real state and depth: 50 successive policy ticks match across the two adapters.
node --test ops/simulators/physical-runtimes/verify-policy-parity.mjs

# Actual Bullet model/measurement adapter, free root, source torque caps and both tasks.
node --test ops/simulators/physical-runtimes/verify-g1-bullet.mjs

# A complete fresh MuJoCo task or a measured Bullet attempt stopped after a fall.
node tools/simulators/check-g1-task.mjs mujoco pickup
node tools/simulators/check-g1-task.mjs mujoco transport
node tools/simulators/check-g1-task.mjs bullet pickup
node tools/simulators/check-g1-task.mjs bullet transport

# Recompute the release evidence and source hashes after any runtime/controller change.
node ops/simulators/physical-control/check-fixtures.mjs --write
```

`g1-baselines.json` is the release audit record, including settings, actual outcomes and SHA-256 hashes of the executing source. A source change makes that evidence stale until the checks are recomputed. The public task-availability record identifies the reviewed fixtures; it must distinguish availability to inspect a physical attempt from confirmed task success. MuJoCo fixture success does not imply Bullet success, another robot's capability, or hardware validation.

The source policy export can be reproduced with Python 3.12, PyTorch 2.8.0, NumPy and the pinned upstream checkout:

```sh
python ops/simulators/physical-control/export-policies.py \
  --source /path/to/g1-mocap-free-box-locomanipulation \
  --destination simulators/assets/physical-controllers \
  --fixtures ops/simulators/physical-control/network-fixtures.json
```

The export reads the source tensors and motion. It writes deterministic float32 tensors, descriptors and independent TorchScript outputs; it does not train a new policy. Preserve the upstream revision, source policy hashes, licences and notices. No source robot or task should be silently replaced to make a check pass.
