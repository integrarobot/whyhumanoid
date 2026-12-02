# Recorded native task experiments

Verified 2026-12-02. These are native CPU executions of the laboratory's object experiments. The humanoid pose is a prescribed illustration supplied by the browser. The recordings do not simulate a humanoid's balance, joint dynamics, fingers, perception or task policy.

## PyBullet recipe

Use Python 3.12 in an isolated environment, with `pybullet==3.2.7`. The reference run used Python 3.12.16 on Darwin ARM64. The exact package version, API version, platform, source hashes and parameters are included in every recording.

```sh
python3.12 -m venv /tmp/wh-task-pybullet
/tmp/wh-task-pybullet/bin/python -m pip install -r ops/simulators/tasks/requirements.txt
/tmp/wh-task-pybullet/bin/python ops/simulators/tasks/pybullet.py --output simulators/assets/task-traces/pybullet.json
```

PyPI had no compatible wheel for this capture's macOS ARM64/Python combination, so the package compiled locally. Its bundled legacy zlib defines `fdopen` before the current macOS SDK declares it. The initial build failed in `_stdio.h`; preincluding stdio fixed the build without modifying the source:

```sh
CFLAGS='-include stdio.h' /tmp/wh-task-pybullet/bin/python -m pip install pybullet==3.2.7
```

The recipe creates a `DIRECT` connection for each run, uses no rendering, networking or service, disconnects after the run and writes four records under `runs`. Each record can be passed directly to `taskLab.loadRecording(record)`.

## Geometry and controller

- Transport: box half extents 0.14 × 0.18 × 0.28 m; four 0.03 kg cylinder wheels, radius 0.06 m and full length 0.044 m, at x ±0.11, y ±0.15, z −0.30 m relative to the box. All four joints rotate about Y. Total mass equals the selected object mass; the base mass is total minus 0.12 kg.
- Pickup: a free cube with 0.09 m half extents and the selected mass, initially centred 0.095 m above the floor.
- Gravity: −9.81 m/s². Native integration step and sample interval: 0.002 s. Solver iterations: 60. The floor is a plane. Base and link inertias are the analytical box/cylinder inertias.
- The Python `task_pose` duplicates the reference `taskPose`. Boundary and extreme-parameter checks cover 168 poses, with maximum observed difference 2.78 × 10⁻¹⁷.
- Transport uses kp 100 N/m and kd 16 N·s/m; its bounded horizontal tow acts at the base body's centre of mass and omits handle torque. Pickup uses kp 220 N/m and kd 20 N·s/m with mass × gravity feedforward. It latches only after the guided hand is within 0.16 m. Both cap the full force vector at the selected limit.
- Wheel viscous damping is applied as torque −0.001 × joint speed. No wheel motor drives the suitcase. The recorded joint angles come from the engine.

The JSON includes `nativeModel` checks queried from PyBullet after construction: masses, collision dimensions, joint axes/origins and cylinder orientations. It also retains measured linear velocity so the applied force can be checked against the previous engine state.

## Solver differences

The primitive geometry, masses, axes, guided trajectory and coupling law match the reference. The two solvers are not interchangeable numerical models:

1. MuJoCo's 0.001 kg·m² hinge armature has no direct equivalent in this Bullet recipe and is omitted. It is not silently folded into a physical wheel inertia.
2. Bullet's contact ERP/CFM and constraint solver are not MuJoCo's `solref` or `implicitfast`. Equal iteration numbers do not establish equal convergence.
3. Bullet multiplies the two bodies' sliding-friction values. Each surface receives √μ so the effective pair coefficient equals the reference's nominal μ. Rolling and spinning friction are zero. [Bullet's primary combination implementation](https://github.com/bulletphysics/bullet3/blob/master/src/BulletCollision/CollisionDispatch/btManifoldResult.cpp).
4. The reported contact count is Bullet's contact-manifold point count. It is not comparable as a quality score to another engine's contact count.

These records demonstrate different software responses under stated assumptions. They do not measure sim-to-real error, validate a robot product or establish a fidelity or performance ranking.

## Recorded conditions and outcomes

All runs use floor friction 0.60, destination distance 1.50 m, side offset −0.35 m and route speed setting 0.40 m/s. Default conditions use mass 2 kg and coupling cap 90 N; the heavy/weak preset uses 12 kg and 30 N.

The following outcomes are calculated by the shared browser `taskOutcome` from the last native sample. They are not hardcoded successes in the recording:

| Record | Final object height | Peak coupling force | Outcome under the shared criteria |
| --- | ---: | ---: | --- |
| `transport-default` | 0.35999 m | 1.421 N | Target reached upright; position error 0.00386 m |
| `transport-heavy-weak` | 0.35999 m | 8.521 N | Target reached upright; position error 0.00874 m |
| `pickup-default` | 0.96003 m | 24.023 N | Object reaches the hold zone |
| `pickup-heavy-weak` | 0.08999 m | 30.000 N | Object remains on the floor |

The heavy suitcase still succeeds: its required force stays below 30 N. The heavy pickup fails because the cap is below the object's approximately 117.72 N weight. A test preset is not required to fail merely because its label sounds difficult.

## Verification

Two independent native processes reproduced every frame exactly on the tested platform. The receipt is [pybullet-verification.json](pybullet-verification.json), with per-series hashes and summaries. This establishes local repetition, not determinism on arbitrary platforms.

```sh
node --no-warnings --test tools/test-task-engines.mjs tools/test-task-traces.mjs
```

The 15 tests cover selector/atlas coverage and labels, navigation and exports, source/recipe hashes, native geometry, finite state, timestamps, unit quaternions, force bounds, every step of the reference coupling law, contact, physical wheel rotation, pickup's engagement gate, the two task outcomes, Python/JavaScript trajectory parity and the independent repeat receipt. CI does not need PyBullet: it checks the recorded evidence and uses Python's standard library for pose parity.

Browser replay integration, production deployment and the published runtime label require separate verification by the release owner. Loading a recording does not recalculate it when a visitor edits parameters.
