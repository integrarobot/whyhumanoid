# Real browser physics: Bullet / Ammo

Updated: 2026-12-02. This implementation computes new physics in the visitor's browser or worker. It is not a trace player. Public task integration is verified separately from the adapter tests below.

## Engine identity and reproducibility

The unchanged official Ammo build is pinned to [kripken/ammo.js commit c8779e60159d428f11ff1eb553dc9b6b6e2d317a](https://github.com/kripken/ammo.js/tree/c8779e60159d428f11ff1eb553dc9b6b6e2d317a), under the zlib licence. The local binary, wrapper, licence and SHA-256 receipt are in `simulators/assets/vendor/ammo/`. This is Bullet compiled to WebAssembly through Ammo, **not the Python PyBullet runtime**. The build does not expose a binary semantic version; the commit and byte hashes identify it. Its wrapper exposes rigid bodies, hinge/slider/fixed constraints, contacts and ray queries, but not `btMultiBody` or a URDF loader.

Articulated robots therefore use a maximal-coordinate formulation: one rigid body per fixed-connected link cluster and native constraints between clusters. `loadBullet()` supports a page through a local classic script and a classic worker through `importScripts`. An ES module worker must supply Ammo itself or use the application's classic-worker wrapper. The calculation does not need a server process, accounts, a cloud GPU or a paid service.

Run the independent tests from the repository root:

```sh
node --no-warnings --test ops/simulators/physical-runtimes/verify-bullet.mjs
```

The tests load the actual vendored WASM bytes. At this revision, 18 adapter/model tests pass: byte provenance/licence, full inertia reconstruction, real compiled-MuJoCo conversion, fixed-cluster mass/COM/inertia conservation, torque-limited PD, asymmetric hinge limits with a nonzero initial angle, free-base gravity, direct neural torque clipping, source dimensions/orientation in ray queries, actual robot–object contact support, near-point coupling and pair momentum, bilateral tendon equivalence to MuJoCo, the real H2 URDF with original collision vertices, R1/Luna/Elf2 source geometry and dynamics, the minimum UI mass, and explicit rejection of unsupported mimic constraints.

`bullet-h2-probe.json` and `bullet-g1-conversion-probe.json` are adapter probes, not certificates that either task succeeds. An uncontrolled H2 falls. The compiled G1 probe has no locomotion policy. A free-body fall is an expected result of these probes and evidence against a hidden root-position animation.

Two further independent suites verify G1 integration and policy parity:

```sh
node --no-warnings --test ops/simulators/physical-runtimes/verify-g1-bullet.mjs
node --no-warnings --test ops/simulators/physical-runtimes/verify-policy-parity.mjs
```

Both have two passing tests, one per task. The first compares initial MuJoCo/Bullet observations and checks 500 fresh Bullet steps, source effort caps and native contacts. The second runs the portable and MuJoCo-bound controller APIs on identical current MuJoCo state and depth for 1,000 integration steps; all 50 policy updates agree in observation, history, action, motor targets and bounded PD effort. These checks do not establish successful sim-to-sim task transfer. Together, the three suites have 22 passing tests.

## Model import and explicit approximations

`bullet-math.js` accepts `physical-model-v1` source manifests. The model's metric dimensions are retained. The importer:

- preserves link masses, centre-of-mass translations/orientations and all six symmetric tensor entries by diagonalising each fixed cluster's aggregate inertia;
- merges fixed links with the parallel-axis theorem; massless non-colliding fixed visual/sensor frames remain frames, rather than receiving invented masses;
- preserves source joint origins, axes, bounded ranges, effort caps and velocity caps when provided; missing actuator effort blocks actuation;
- uses original primitive collision shapes or the convex hull of original mesh vertices, with a stated 1 mm collision margin;
- rejects missing collision geometry, colliding links without valid inertial data, unimplemented joint types and mimic joints;
- adds no passive damping or friction when the source leaves it unspecified. This is an idealisation, not a measured hardware loss.

Bounded hinges use an internal reference at the middle of the source range, so Ammo's wrapped angle does not truncate a range when the initial joint position is nonzero. A bounded range wider than one revolution is explicitly unsupported. Continuous joints use unwrapped measured angles. Adjacent constrained bodies have their mutual collisions disabled; other robot self-collision is enabled unless the caller explicitly disables it.

`bullet-mujoco.js` converts an actual compiled MuJoCo robot subtree. It retains compiled mass, COM orientation and principal inertia; actual initial body transforms, `qpos`, hinge pivot `jnt_pos`, effort caps and geometry. Compiled mesh vertices already include MuJoCo's mesh processing and are paired with compiled geom transforms; source mesh scale/pose is not applied a second time. Rendering consumes original compiled geom descriptors, separately from collision hulls.

The two solvers remain different. MuJoCo armature is recorded as a conversion gap and is not represented as a fictitious body mass. MuJoCo contact `solref`/`solimp`, detailed friction modes, actuator dynamics and exclusion tables are not automatically reproduced in this Bullet adapter. The current Bullet world uses 80 solver iterations, zero restitution, explicit source joint losses and a global Coulomb friction coefficient. These differences can change policy stability and task outcomes. Importing the same physical asset does not establish hardware fidelity or successful policy transfer.

## API

```js
const world = createBulletWorld(Ammo, manifest, {
  basePose, meshVertices, visualMeshes,
  gravity: [0, 0, -9.81], friction: 0.6,
  selfCollision: true, collisionMargin: 0.001
});

// A fresh native physics step. Actuator effort is clipped to the source cap.
const frame = world.step(0.002, {
  right_knee_joint: {torque: requestedNeuralPolicyTorque},
  left_knee_joint: {position: 0.4, kp: 60, kd: 3}
});
```

An absent/null target leaves the actuator unpowered; source passive losses can still act. Position targets use PD. A direct `torque` target bypasses PD. `maxEffort` may reduce the source effort cap, never increase it. Steps never write robot body transforms or move a kinematic root.

Snapshots contain `time`, `engine`, `robot` base link pose, source-link `bodies`, native measured `joints`, world `geoms`, optional free `object`, `contacts`, `graspEngaged` and `forceN`. Body and geom quaternions use XYZW. `joints[].torque` is the applied actuator torque and `passiveTorque` is reported separately. Contact `impulse` is Bullet's solver impulse, not a force in newtons; do not label it as such without dividing by the applicable timestep and explaining aggregation.

`getBodyState(name)` returns the actual COM pose and world linear/angular velocities of that link's rigid cluster. It does not claim that COM and source link origin coincide. `getPointState(name, localPoint)` transforms a point from the named source link frame and includes `vCOM + omega × r`. `raycast(from,to,{mask})` queries native collision geometry and returns body, hit fraction, distance and point; mask `6` excludes the robot and includes floor/task objects.

`createBulletPhysicalWorld({manifest, settings, fetchAsset, progress, ammo})` in `bullet-factory.js` supplies the generic worker/renderer contract. It loads original collision vertices and visual STL triangles, places the lowest initial collision 3 mm above the floor once, then lets the free robot evolve. Supplying an explicit base pose bypasses automatic floor placement. Neither route rescales the robot.

## Task objects and hand coupling

`addTaskObject({task,mass,halfExtents,position,quaternionXyzw,inertiaDiagonal,...})` creates a free native body with a finite total mass between 0.2 and 12 kg. Pickup defaults to a box but accepts source dimensions, initial pose and inertia. Transport adds four independent native wheel bodies and four unpowered hinges; wheel radius, width and four local positions are configurable. The generic suitcase has four 0.03 kg wheels included in the requested total mass, zero restitution and an explicitly chosen axle damping of 0.001 N m s/rad. These scenario parameters are not manufacturer data. A task bridge must state which source scene values it overrides.

```js
world.setGrasp({
  enabled: true,
  robotLink: 'right_palm', robotPoint: [0, 0, 0],
  objectPoint: [0, 0, 0.5],
  mode: 'spatial-tendon', restLength: 0.5, kp: 80, kd: 6,
  preAttached: true, maxForce: 500
});
```

Coupling applies equal/opposite forces at the real hand/object points, including the resulting torque about each COM. It never pushes only the object COM or suppresses the robot's reaction. A normal rigid-palm grasp can latch only when points come within the stated threshold, at most 0.16 m. A pre-attached tether must be explicit; it models a scenario's existing connection, not a successful grasp discovered at a distance.

`mode:'spatial-tendon'` is a bilateral spring/damper: signed axial force is `kp*(length-restLength) + kd*lengthRate`, including compression below the rest length. This matches the single-rest-length MuJoCo spatial tendon in an independent actual-MuJoCo/actual-Bullet test. `mode:'tendon'` is a distinct tension-only cable, slack below rest length. The default point spring is three-dimensional. All three are approximations for rigid hands; none simulates a dexterous finger grasp. The caller's force cap is explicit and bounded by 500 N. `getGraspForceInfo()` returns the latest unsaturated requested force and applied capped force separately; a task bridge can implement an explicit overload release instead of confusing saturation with a break threshold.

## Interpreting task results

A policy can fail in Bullet despite succeeding in MuJoCo. Source parameters, bounded actuator torques, native contacts, falls, object motion and measured outcomes should remain visible. A shadow MuJoCo model may compute observation transforms with `mj_forward` after receiving Bullet state; it must not advance a second physical scene or replace Bullet's integration. Depth observations must come from the Bullet scene if they influence the Bullet controller. Task results must be measured from native state, not inferred from a controller phase or a target pose.
