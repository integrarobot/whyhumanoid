# Articulated robot laboratory

Updated: 2026-12-02. This replaces the primary illustrated task demo with fresh articulated physics. The earlier guided demo remains explicitly labelled and collapsed. Robot model explorer remains the final block.

## Executable scope

| Physical source | MuJoCo | Bullet / Ammo | Task controller |
| --- | --- | --- | --- |
| G1 29DoF rigid-hand LSY research configuration | Fresh dynamics | Fresh dynamics | Both attempts execute. Source policy passes both tasks in MuJoCo; transfer falls in Bullet. |
| H2 | Joint PD dynamics probe | Joint PD dynamics probe | No compatible walking/manipulation controller checked. |
| H1-2 with hands | Joint PD dynamics probe, including 12 mimic equalities | Blocked: mimic constraints not implemented | No compatible task controller checked. |
| R1 | Joint PD dynamics probe | Joint PD dynamics probe | No compatible task controller checked. |
| Luna serial URDF | Joint PD dynamics probe | Joint PD dynamics probe | Parallel linkage MJCF is a different configuration; no compatible task controller checked. |
| Elf2 dof25 | Joint PD dynamics probe | Joint PD dynamics probe | No compatible task controller checked. |
| Calvin, Oli, ergoCub SN003, BamBot v0, EVE R3 | Blocked for documented source gaps | Blocked for documented source gaps | No substitute robot dynamics. |

The requested universal matrix is not complete. The other catalogue entries require native hosting, appropriate provider access, or have a different scope (kinematics, robot-specific packages, task frameworks or learned dynamics). Their buttons explain the actual limitation and never run a substitute engine. This change adds no paid hosting, server credentials, arbitrary code execution or access entitlements.

## Execution and measurement

The main thread renders exact source geometry from engine-generated poses. A fresh classic Worker owns each physics world. Reset, model change and engine change terminate the old Worker before starting a new one; source mesh models otherwise grow a shared WASM heap beyond its memory limit. New measurements run independently of replay.

The G1 controller generates bounded motor torques at 1 ms integration steps with neural policy updates at 50 Hz. The robot base and object are free. Pickup uses rigid-palm contacts. Transport uses four passive wheels and a declared ideal compliant handle connector with equal and opposite force/torque reactions. Neither task prescribes robot or object motion after initialization. The pickup reference includes joint targets and task observations, not a root/object pose overwrite.

Bullet uses the same source masses, full inertias, frame transforms, joint and effort limits. MuJoCo is used to compile the source MJCF and obtain initial kinematic metadata, then disposed. Only Bullet integrates a Bullet rollout. Maximal-coordinate constraints, convex-hull contact, friction and missing scalar armature equivalence differ from MuJoCo, so a trained controller is not assumed to transfer successfully.

Outcomes inspect every integration step. Measurements are sampled at 50 Hz and displayed poses at a lower rate. A measured fall ends an attempt after 150 ms; bending during pickup is not itself a fall. Source caps are checked against motor torques. Pickup requires over 30 cm lift, physical hand contact, no fall and no effort violation. Transport requires over 1 m travel, an upright suitcase, an observed physical coupling still connected at the end, no fall and no effort violation. Criteria describe the selected experiment, not hardware acceptance certification.

An exported record identifies engine build, source revision, configuration, integration step, controller scope, measured samples, replay states, stop reason and outcome. Edited conditions remain executable experiments and are labelled as different from the checked fixture. A verified fixture can have an expected failed outcome.

## Reproduce

From the repository root:

```sh
node --no-warnings --test tools/test-robot-model-explorer.mjs
node --no-warnings ops/simulators/physical-control/check-fixtures.mjs --write
node tools/build-pages.mjs
node tools/build-pages.mjs --check
node --test tools/test-csp.mjs
node tools/check-csp.mjs
node tools/check-public.mjs
```

The existing CI entry for `test-robot-model-explorer.mjs` imports the physical source, controller, Bullet and parity tests. `check-fixtures --write` recomputes four fresh worlds and stores source hashes; it never creates replay data for the main task button. Source changes invalidate the evidence check until the baselines are recomputed.

With a separately installed Playwright available through `NODE_PATH`:

```sh
node tools/verify-physical-lab.mjs --out /tmp/physical-local.json --shots /tmp/physical-local
node tools/verify-physical-lab.mjs --base https://whyhumanoid.com --out /tmp/physical-production.json
```

The browser check exercises real Workers/WASM, both tasks and engines, measured failures, source-specific mass, blocked combinations, export, pause/step, timeline and responsive layout under the existing CSP. It does not mock physics. Browser widths emulate mobile layouts; a physical phone's memory and speed are not established by desktop Chromium.

See [source audit](physical-models/README.md), [controller contract](physical-control/README.md), [Bullet adapter](physical-runtimes/README.md), and the upstream licence/notices retained alongside each asset.
