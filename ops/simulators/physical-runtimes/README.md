# Real browser physics: Bullet / Ammo

Updated: 2026-12-02. Both profiles below compute fresh native WebAssembly dynamics. Neither is PyBullet, a recording player, a prescribed root trajectory or a kinematic robot animation.

## Two explicit runtime profiles

The **generic source-model probe** retains the unchanged official Ammo build at [commit c8779e60159d428f11ff1eb553dc9b6b6e2d317a](https://github.com/kripken/ammo.js/tree/c8779e60159d428f11ff1eb553dc9b6b6e2d317a), under zlib. Its files, licence and byte hashes remain in `simulators/assets/vendor/ammo/`. This wrapper exposes rigid bodies, hinge/slider/fixed constraints, contacts and scalar ray queries, without `btMultiBody` or a URDF parser. The adapter creates one dynamic rigid body per fixed-connected source cluster and native maximal-coordinate joint constraints. Scalar rotor armature is a stated conversion gap for this legacy profile. `loadBullet()` supports a page/classic worker; native Node probes pass an instantiated module as demonstrated by `verify-bullet.mjs`.

The **G1 task profile** uses the separately built [Bullet 3.27 source](https://github.com/bulletphysics/bullet3/tree/d3afe76132fc76b0f9b2359cbaef47a3766e7fbb), commit `d3afe76132fc76b0f9b2359cbaef47a3766e7fbb`, with float64 Ammo bindings, native Featherstone articulated-body dynamics, source scalar joint armature and native impulse contacts. It is a modified open-source build, identified by `simulators/assets/vendor/ammo/task/provenance.json`. It does not replace the legacy binary silently. `loadTaskBullet()` verifies and instantiates the same task artifact in Node and the browser. The Emscripten incoming-module API explicitly retains `wasmBinary` and `locateFile`, so the checked bytes are consumed in a classic worker rather than accidentally fetched relative to the worker entry script. The public G1 factory rejects the old module. No account, server process, cloud GPU or paid service is required.

The complete local build recipe, retained licences, source patch, toolchain and limitations are in [bullet-task-build/README.md](bullet-task-build/README.md). The default G1 controller uses the original pickup/walking networks and source PD gains, with a declared finite-task carry-reference correction and native COM/velocity ankle feedback. MuJoCo compiles and initializes the original MJCF once; its task model/data are then disposed. Bullet alone integrates all robot/object bodies and contacts. Archived analytical-controller experiments live under `experiments/` and are not imported by the public task runtime.

## Physical import and measured state

`bullet-math.js` accepts `physical-model-v1` source manifests. It preserves metric dimensions, link mass, COM translation/orientation and all six symmetric tensor entries. Fixed clusters use the parallel-axis theorem; massless non-colliding sensor/visual links remain frames. No tiny substitute mass or generic human-sized robot is introduced. Source joint origins, axes, limits and documented effort/velocity caps remain explicit. Missing actuator effort blocks actuation; unsupported mimic transmissions, missing colliding-body inertia and unsupported geometry are rejected.

`bullet-mujoco.js` reads the actual compiled robot subtree, including initialized body transforms, nonzero `qpos` reference, off-origin `jnt_pos`, principal inertia and compiled geom frames. Compiled mesh vertices already include source mesh processing, so mesh scale/pose is not applied twice. Source visual triangles remain separate from the collision support accelerator. No height normalization is applied.

The task profile represents source one-DoF armature in the articulated denominator before inversion. The cached inverse also determines native contact-impulse response. Contact softening, static stiction, implicit loss constraints and detailed contact modes remain different between Bullet and MuJoCo. Source viscous/Coulomb coefficients oppose measured joint velocity; unspecified losses add no substitute. Robot/floor/object body friction coefficients reproduce robot–floor and robot–object 1.0, floor–object 0.6; robot–robot mixing is 1.667 rather than MuJoCo's 1.0. Generic probes default to 1 mm collision margin; G1 task hulls use 0.5 mm. Original primitives or convex hulls of unchanged compiled vertices define collision geometry.

```js
const world = createBulletWorld(ammo, manifest, {
  formulation: 'featherstone', // requires the reviewed task build
  gravity: [0, 0, -9.81], friction: 0.6, selfCollision: true
});
const frame = world.step(0.001, {
  right_knee_joint: {torque: requestedTorque},
  left_knee_joint: {position: 0.4, kp: 60, kd: 3}
});
```

Missing/null targets leave motors unpowered while documented passive losses may act. Direct torque bypasses PD. Position targets use PD. `maxEffort` may reduce the source effort cap, never increase it. Steps do not write robot body transforms, free-root positions or joint positions.

Frames expose time, engine identity, source-link body poses, native joint position/velocity/applied actuator torque, geometry poses, a free task object, contacts and grip force. Quaternions are XYZW. Passive joint torque is separate from actuator torque. Contact `impulse` is a native solver impulse; dividing by the applicable timestep and stating aggregation is required before reporting newtons. `getBodyState(name)` returns actual cluster COM pose and world linear/angular velocities. `getPointState(name, localPoint)` includes `vCOM + omega × r`; COM and source link origin are not assumed equal.

## Certified hull and sensor acceleration

The unoptimized native convex support query scans every point. Standard Bullet `optimizeConvexHull()` was evaluated and rejected for an exact-shape claim: its integer hull reconstruction moved extrema, and even selecting its original vertex IDs omitted sub-grid protrusions. MuJoCo's existing mesh graph also truncated some hand meshes through source `maxhullvert` limits. Those approximate routes are not used by the final accelerator.

`g1-bullet-hulls.json` instead contains Qhull indices into unchanged raw Float32 source coordinates and a connected reciprocal adjacency graph. All 46 active collision meshes are certified against every original point and all double-precision hull planes at 1e-12 m, plus 4,102 sampled support directions. The largest measured plane residual is 9.02e-17 m; sampled support error is zero. It reduces 103,865 raw vertices to 29,220 original extreme vertices. `bullet-hull-profile.js` checks the reviewed profile SHA, source commit, per-mesh raw-byte SHA and graph bounds before attaching it; a missing/mismatched profile retains the complete raw cloud and records a gap.

The modified Bullet support shape performs a graph hill-climb over those same coordinates. Independent native tests compare support to all raw vertices, including sub-grid adversaries. Equal-support vertex tie-breaking and resulting contact ordering may differ; successful task outcomes are therefore rechecked with the final binary/profile, rather than inferred from hull equivalence alone. Masses, inertias, scales and physical dimensions are unchanged.

`raycast()` queries fresh native geometry. `raycastDepth()` batches the same ordered 64×48 pixel-centre rays in native Bullet and returns metric axial depth. Sensor calls neither integrate nor apply forces. Batch/scalar depth and neural actions are compared at four live task states. The camera reads actual Bullet body poses; it does not use a MuJoCo render, stored image, replay or predicted object position. Native hull rays differ from source visual rays during self-occlusion, which remains a transfer limitation.

## Task objects, grip and finite controller scope

`addTaskObject` creates a free native body with total mass between 0.2 and 12 kg and source dimensions/orientation. Transport has four dynamic 0.03 kg wheel bodies included in the requested mass, four unpowered native hinges, source wheel dimensions and native shape-derived inertia. Axle damping is 0.001 N m s/rad. These scenario values are modelling choices, not manufacturer measurements.

The transport handle uses a bilateral compliant spring between actual palm/handle points: 80 N/m, 6 Ns/m and 0.5 m rest length. Equal and opposite forces and moments react on both bodies; overload releases it. This ideal handle grip does not simulate finger closure.

Pickup allows a declared ideal rigid-hand grip only after bilateral native hand–object contacts within 1 mm and a positive measured impulse. Two point springs at the actual contact points use 400 N/m and 12 Ns/m. The sum of applied force norms is bounded by the selected grip capacity, and overload releases it. While engaged, only the two hand-body/payload collision pairs are replaced by this grip; other collisions remain active. Applied ideal grip force and native hand-contact normal force are separate telemetry channels.

The source pickup CNN first lifts the object. At the measured lift/posture/foot-support guard, desired joint references transition smoothly to a finite carry reference with zero reference velocity. An offline source-model IK correction may centre planned COM over flat feet while preserving planned palms/object pose. This changes desired motor targets only: the actual robot, feet and payload remain dynamic, source torque caps remain enforced, and no root-position controller is added. During carry, the mass-weighted COM and velocity of the native robot and connected payload are measured relative to the average source sole centres in pelvis-yaw coordinates. Ankle pitch receives `2 * forwardError + 0.6 * forwardVelocity`; ankle roll receives the opposite lateral correction. Each offset is bounded to 0.3 rad and ramps in over 0.3 s. It is added before the original PD gains and source torque caps. Only motor targets change; no root force, body pose assignment, analytical MuJoCo dynamics or new object force is introduced. Planned static feasibility is not a dynamic or hardware guarantee.

The published validation windows are six simulated seconds for transport and 9.9 for pickup. Pickup requires a sustained lift over 0.3 m for at least two seconds and a raised object/grip at the end; a height peak followed by a drop/fall is insufficient. Real drift and extended failures are retained in receipts. The graph/IK1 profile **without native COM feedback** passed Node but fell at 8.003 s in real Chrome; its extended Node run fell at 14.279 s after 11.078 s of continuous hold above 0.3 m. Those are historical controller profiles, as are earlier 10.862/13.255 s failures. The current controller adds the explicitly described feedback, passes the complete 9.9 s preset independently in Node and real Chrome, and does not rely on equal Node/Chrome trajectories. Measured final object lift was 0.4405 m in Node and 0.5665 m in Chrome; horizontal travel was 2.586 m and 1.655 m respectively. Node final object speed was 1.688 m/s, so the 9.9-second result must not be presented as stationary holding. An independent real-Chrome extension reached 18.001 s without a fall or grip release: final lift 0.5009 m, continuous hold 14.862 s, final object speed 0.00250 m/s and maximum grip force 30.861 N. All 24 runtime/asset fingerprints matched before and after the extension. This is a measured 18-second boundary, not a proof of indefinite stability. An upright alternative was discarded. No indefinite or universal holding claim is made. Modified payloads, placements, grip settings and speeds can fail.

## Verification

```sh
node --test ops/simulators/physical-runtimes/verify-bullet.mjs
node --test ops/simulators/physical-runtimes/verify-bullet-articulated-inertia.mjs
node --test ops/simulators/physical-runtimes/verify-bullet-coupled-dynamics.mjs
node --test ops/simulators/physical-runtimes/verify-bullet-hulls.mjs
node --test ops/simulators/physical-runtimes/verify-bullet-depth.mjs
node --test ops/simulators/physical-runtimes/verify-bullet-worker-loader.mjs
node --test ops/simulators/physical-runtimes/verify-g1-bullet.mjs
node --test ops/simulators/physical-runtimes/verify-policy-parity.mjs
node tools/simulators/check-g1-task.mjs bullet transport
node tools/simulators/check-g1-task.mjs bullet pickup
```

The legacy adapter suite separately checks pinned upstream bytes, source mass/COM/full tensor, physical contacts, gravity, capped torque, wheel/grip dynamics, borrowed binding ownership and supported model imports. G1 physical suites check four 1 Nm response columns, four native point-impulse columns and simultaneous torque/Coriolis response of all 29 joints plus six free-base velocities at nontrivial poses and zero/source/heterogeneous armatures. MuJoCo evaluates M/bias/J only for those independent analytical references, never the tested rollout dynamics. The policy-parity suite holds current state/depth inputs identical to isolate observation/history/action/target arithmetic. Full task checks separately require actual native outcomes.

`bullet-h2-probe.json` and `bullet-g1-conversion-probe.json` are historical adapter probes, not task-success certificates. Uncontrolled source robots may fall; the probe does not hide that fall with a root animation. Reproduction/certification inputs are retained under `ops/`; private research outputs are not publication assets.
