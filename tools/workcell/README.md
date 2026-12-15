# Unitree G1 workcell planner

An authored connector-potting layout study for whyhumanoid. Blender and the browser share the same sampled joint motion. This is kinematic planning, not a physical robot controller or proof of task feasibility.

## Exact robot configuration

- Catalogue: [Unitree G1](https://whyhumanoid.com/robots/unitree-g1-138/), record `hum_FvlRWz-uljF55_Z6`.
- OEM source: `unitreerobotics/unitree_ros`, commit `42af0795621533717003885bdcbe1c88266a1ce4`.
- Variant: `robots/g1_description/g1_29dof_mode_15_with_dex1_1.urdf` (mode 15, 5010 wrists, 29 body joints and four modelled prismatic finger joints).
- Original URDF SHA-256: `1a0a4f493d6686cd93952d8e67d6144d4c337929151c745e0440b8a28f08ed1a`.
- Nominal manufacturer standing height: 1.32 m. Source visual height at all joint values zero: 1.322845491 m. No rescaling is applied to match the rounded specification.
- Models and meshes retain Unitree's BSD 3-Clause licence. Preserve `UNITREE-LICENSE.txt`, `source-receipt.json` and the unmodified URDF. No endorsement is claimed.

The 23-DOF base G1, other wrist revisions, Dex3 hands, G1+ and optional configurations are not interchangeable with this model. Model identity is separate from task/layout settings. Imports require the supported variant and source hash; generic v1 plans must be adapted explicitly.

## Kinematics and scope

URDF convention: parent link transform × joint origin (translation, extrinsic Rz Ry Rx) × joint-axis motion. Visual origins and mesh scale are separate. The source X-forward/Y-left/Z-up frame is rotated +90° about world Z to face the bench. Pelvis height is computed from the lowest OEM sole mesh at zero. Feet and waist stay fixed at source zero; no locomotion is planned.

Each arm has seven source joints. Damped least-squares IK tracks TCP position and a downward tool axis with source joint bounds projected at every iteration. Rotation about the tool axis is free, so this does not establish an oriented grasp. Consecutive samples warm-start from the preceding solution. The 24 Hz samples enforce source velocity caps, including the fingers; playback interpolates scalar joint values, preserving their position and segment speed bounds. A failed search is reported, not proof that no solution exists.

The TCP is an explicit planner assumption: `[0.125, 0, 0]` m in each Dex1-1 base frame, in the fingertip contact region. The original mesh inner gap at zero is 45.876835 mm; symmetric prismatic displacement controls jaw opening. Connector closure is 45 mm and syringe closure 33 mm, without contact solving. These are illustrative grasp choices, not calibrated robot/tool data.

All 33 movable-joint positions are audited; legs and waist stay at zero. Cartesian target checks use 2 mm / 1° tolerances. The compact layout uses a 0.70 m bench and source-size parts. Timings are an illustrative 46 seconds, not an industrial cycle estimate. Failed transfer paths leave parts at source. Fixture checks use axis-aligned rectangles only.

Not validated: self/scene collision, balance, grasp, contact, payload, torque, acceleration, singularity margins, cable routing, perception, epoxy flow, dosage, curing, process tolerances, safety or real hardware execution. A passing kinematic result is not deployment approval.

## Rebuild Blender offline

Requires Blender 5.2+ and Node.js 22+ for generating a plan. The source archive includes the original meshes and URDF, the baseline plan, fonts with OFL licences and the whyhumanoid brand PNG. Do not fetch a mutable upstream branch during a build.

```sh
node export-plan.mjs default-plan.json
blender --background --python build-workcell.py -- --plan default-plan.json --out rebuilt --urdf models/unitree-g1/g1_29dof_mode_15_with_dex1_1.urdf --brand brand.png --fonts fonts --render
```

For an edited layout, use the JSON exported by the web planner directly with `--plan`. `export-plan.mjs` regenerates the baseline only. Blender imports the original STL geometry without simplification or rescaling, creates fixed joint-origin frames plus single-axis motion frames, adds 33 native local limit constraints, and keys the same joint samples with linear scalar interpolation. The original URDF, model metadata and licence are also embedded in the `.blend`.

`prepare-g1.py` regenerates `g1-model.mjs` from the original URDF and meshes; it needs Python with NumPy. It never writes URDF XML. `g1-fk-reference.json` records independent homogeneous-matrix FK at zero, each joint's two limits and 12 seeded configurations. Do not regenerate reference values to conceal a failing check.

## Browser integration

Copy `workcell-core.mjs`, `g1-model.mjs`, `g1-kinematics.mjs`, `workcell.js`, `workcell.css`, GLB, images and downloads to the site's workcell asset directory. The host site supplies its reviewed Three.js vendor files. The shared `simulator-camera.js` sits in the parent asset directory. `simulator-workbench.js`, its profiles and CSS provide the common DOM controls on both the landing page and dedicated page. The archive includes these helpers in `shared/`; install them into `/simulators/assets/`, alongside the existing vendor directory. The shared `simulator-camera.js` sits in the parent asset directory. `simulator-workbench.js`, its profiles and CSS provide the common DOM controls on both the landing page and dedicated page. The archive includes these helpers in `shared/`; install them into `/simulators/assets/`, alongside the existing vendor directory. `humanoid-workcell.html` is the source page template; use the site's page generator for shared navigation and CSP.

The GLB retains articulated source frames and unit scale. It references the adjacent original `brand.png` with a same-origin URL, avoiding embedded-image blob fetches under the existing CSP. The `.blend` independently packs its fonts and image. No external tracking or layout upload is introduced.

The connector task was inspired by [Ihor Beaver's reference](https://x.com/ihorbeaver/status/2131880879719157930). The fixture geometry and prescribed task logic are an original reconstruction. No unpublished source code from the reference author is included; the robot is the separately licensed Unitree model.
