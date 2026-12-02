# Bullet articulated task build

Updated: 2026-12-02. This is a modified open-source build, not the unchanged upstream Ammo binary. No hosting or paid service is required.

The G1 task integrator is Bullet 3.27, commit `d3afe76132fc76b0f9b2359cbaef47a3766e7fbb`. JavaScript bindings derive from Ammo commit `c8779e60159d428f11ff1eb553dc9b6b6e2d317a`. Both use the zlib licence; original notices are retained. The renderer and neural controller read freshly computed native state. MuJoCo compiles the sourced MJCF and initializes its physical frames, then its model/data are disposed. It does not integrate a second task plant.

`source-armature.patch` adds source scalar joint rotor inertia to the diagonal of the native articulated denominator **before inversion**. The resulting inverse denominator is cached and reused by `calcAccelerationDeltasMultiDof`, including contact impulses. This extension is verified for the one-DoF revolute/prismatic tree supported by our manifest. It does not assert spherical-joint or arbitrary transmission fidelity. The remaining C++ additions expose read-only world-frame link state and a native impulse-response diagnostic.

`ammo.idl` uses float64 for scalar bindings. Legacy callback/character-controller APIs that depended on Ammo-specific old Bullet patches are omitted. Source model masses, full COM inertia tensors, axes, motor effort bounds and scalar armatures remain in the native articulated plant. The task build exports `WhTaskBullet`, leaving the legacy generic-probe `Ammo` module separate.

## Build and reproduce

The reviewed toolchain is Emscripten 7.0.1 (emsdk commit `f559de0f48344b1b192db65556a227e92248eb57`), CMake 3.31.6, the SDK Python 3.13.3 and `-O3` with WebAssembly memory growth. SDK installation is isolated under `/private/tmp/wh-task-bullet-emsdk`; no shell startup files are modified. A free Python 3.12 environment at `/private/tmp/wh-task-pybullet` supplies CMake only.

Run `ops/simulators/physical-runtimes/build-task-bullet.sh /private/tmp/wh-task-bullet-release` from the worktree. `WH_TASK_EMSDK` and `WH_TASK_CMAKE` override those isolated tool locations. The script checks out the pinned Bullet source, applies the documented patch and builds artifacts locally. It never publishes them. Review native regression results before copying `ammo.wasm.js` and `ammo.wasm.wasm` to `simulators/assets/vendor/ammo/task/` and regenerate that directory's `provenance.json` hashes.

Node and the classic browser worker use the same release through:

```js
import {loadTaskBullet} from './simulators/assets/physical-engines/bullet-loader.js';
const ammo = await loadTaskBullet();
```

The loader checks JS/WASM provenance hashes in Node and WASM plus script integrity in a document. The classic worker imports the reviewed local script and instantiates the verified WASM bytes. `TASK_BULLET_FILES` identifies the same artifacts for external verification. The module's `WH_BUILD` metadata identifies the actual Bullet commit, precision, patches and file hashes. Passing the old Ammo module to G1 tasks is rejected.

## Meaningful physical regressions

```sh
node --test ops/simulators/physical-runtimes/verify-bullet-articulated-inertia.mjs
node --test ops/simulators/physical-runtimes/verify-bullet-coupled-dynamics.mjs
node --test ops/simulators/physical-runtimes/verify-g1-bullet.mjs
node --test ops/simulators/physical-runtimes/verify-bullet.mjs
```

The first suite checks four source 1 Nm response columns and four native hand/foot point-impulse responses against independently evaluated source M⁻¹ and M⁻¹Jᵀ. The coupled suite checks all 29 joints and six free-base velocity responses at a rotated, nontrivial pose, under simultaneous torques and Coriolis terms, with zero/source/heterogeneous armatures. MuJoCo only evaluates M and bias in these analytical references; Bullet alone integrates the tested plant. The legacy generic-probe suite separately verifies upstream-byte provenance and physical contacts/torques, including the borrowed static binding-storage ownership regression.

## Task scope and limitations

The declared validation windows are six simulated seconds for transport and 9.9 for pickup. A successful pickup must retain the raised object for at least two seconds and finish still gripping it. A maximum-height frame followed by a drop/fall is not sufficient. Every source motor torque is capped during the complete rollout. Native normal contact forces are reported separately from the capped ideal grip spring force.

The pickup controller first uses the source CNN and fresh native 64×48 head-camera ray depth. After bilateral native hand–object contact, a declared compliant ideal rigid-hand grip may engage. Two point springs use the actual measured contact points, 400 N/m stiffness and 12 Ns/m damping; their combined force norm is capped at the selected grip capacity, and overload releases them. Forces and moments react on the free object and both hands. While engaged, only the two hand-body/payload collision pairs are replaced by this ideal grip. Other collisions remain active. There are no simulated fingers.

When the object is lifted and the robot satisfies the measured posture/foot-support guard, the source CNN transitions over two seconds to a model-derived carry joint reference with zero reference velocity. The offline IK plan preserves both palm/object poses and places combined static COM inside the source foot support polygon; only desired motor targets change at runtime. Native Bullet robot/payload COM and velocity also provide bounded ankle target corrections: `2 * error + 0.6 * velocity` in pelvis-yaw coordinates, pitch forward and roll with the opposite lateral sign, limited to 0.3 rad and ramped over 0.3 s. Original PD gains and source effort caps still determine applied torque. These are desired motor targets, never body poses or generalized-position writes. The base stays free and may move while balancing. The current feedback controller passes the complete 9.9-second preset in both Node and real Chrome, with different measured trajectories. It does not establish stationary or indefinite holding. The prior graph/IK1 profile **without COM feedback** fell at 8.003 seconds in Chrome and at 14.279 seconds in an extended Node test; neither is attributed to the current feedback controller. Earlier 10.862/13.255-second failures are also historical. The final feedback controller was independently extended in real Chrome to 18.001 s without a fall/release, ending with 0.5009 m lift and 0.00250 m/s object speed after 14.862 s of continuous hold. The 24 runtime/asset hashes were unchanged. This measured window still does not establish indefinite stability. Failure, drift and speed measurements remain in the research receipts.

Bullet uses native impulse contacts and convex hull rays. These differ from MuJoCo soft contacts, visual ray geometry and static-friction/implicit-loss constraints. The body coefficient transformation matches robot–floor and robot–object sliding friction of 1.0 and floor–object 0.6; robot–robot mixing is 1.667 rather than MuJoCo's 1.0. Viscous/Coulomb loss coefficients act against measured joint velocity; static stiction is not reproduced. The four transport wheels are dynamic rigid bodies on native hinges, with source dimensions/masses and native shape-derived inertia. This is a task demonstration using sourced physical parameters, not hardware validation or a promise for arbitrary payloads, placements and speeds.

Primary sources: [Bullet pinned source](https://github.com/bulletphysics/bullet3/tree/d3afe76132fc76b0f9b2359cbaef47a3766e7fbb), [version](https://github.com/bulletphysics/bullet3/blob/d3afe76132fc76b0f9b2359cbaef47a3766e7fbb/VERSION), [licence](https://github.com/bulletphysics/bullet3/blob/d3afe76132fc76b0f9b2359cbaef47a3766e7fbb/LICENSE.txt), [Ammo binding source](https://github.com/kripken/ammo.js/tree/c8779e60159d428f11ff1eb553dc9b6b6e2d317a), [G1 controller/model source](https://github.com/learnsyslab/g1-mocap-free-box-locomanipulation/tree/9c0213de26f92fa924fbf69497fc701f750b394c).


## Certified graph and carry-reference reproduction

`export-hull-inputs.mjs <temporary-input-directory>` captures the active mesh coordinates from the same WebAssembly compiler used in the product. `build-original-graphs.py <temporary-input-directory> <repository-root>` uses SciPy 1.18.1 in double precision, without QJ/joggle or quantization, and checks every original point against every hull plane. By default it compares the generated candidate with the public asset without changing it; an intentional replacement requires `--write` and successful certification of every hull. Large compiled inputs and the candidate stay in the temporary directory. The reviewed 46 meshes have zero sampled support error and maximum all-point plane residual 9.02e-17 m. This replaces neither coordinates nor the physical convex hull. Native graph traversal can change equal-support tie-breaking, so task outcomes are revalidated after integration.

`solve-carry.py <repository-root> <entry-state-json>` reproduces the offline source-model IK calculation. `fixtures/g1-carry-entry.json` retains the measured native Bullet entry pose/velocities, not a product playback. The public `g1-bullet-carry.json` contains only desired motor-reference deltas and anchor orientation, with no free-root pose targets. An upright alternative was tested and discarded. There are no additional learned weights or runtime MuJoCo dynamics.

Final native sensor timings in the local diagnostic fell from about120–254 ms/image to14–39 ms/image. Before the COM-feedback correction, optimized native presets ran in 21.26 s wall for 9.9 simulated seconds of pickup and 3.01 s for 6 simulated seconds of transport. The final feedback controller took 33.6–41.1 s wall for 9.9 s in real headless Chrome, and its 18.001-second extension took 84.6 s under concurrent local checks. Timing varies by CPU/browser; no realtime hardware claim is made. The early hypothesis that JS allocation alone caused the slowdown was rejected: the major cost was native O(n) convex support scanning.


## Classic-worker loading contract

Emscripten 7 requires `INCOMING_MODULE_JS_API` to retain `wasmBinary` and `locateFile` explicitly for this build. Without that contract, Node can pass by reading the neighbouring filesystem binary while a classic browser worker incorrectly fetches relative to its entry script. The loader supplies verified bytes and a reviewed binary location. `verify-bullet-worker-loader.mjs` executes the real generated UMD factory in a classic-worker VM with no `process`, `require` or filesystem path, a worker-entry location and a deliberately forbidden network fallback. It must instantiate the actual native exports without fetching. Browser execution is then checked independently. This loading correction changes generated JavaScript/provenance, not the WebAssembly physics kernel.
