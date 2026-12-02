# Physical source audit for the ten existing robot choices

Reviewed: 2026-12-02. Physical data below is the content of a versioned source description, not a measured hardware result. No task controller is implied by an available URDF.

| Robot and exact variant | Source physical data | Remaining issue | Model execution decision |
|---|---|---|---|
| Wandercraft Calvin-40 | No public physical description located in the scoped source search | No versioned physical geometry, per-link mass/inertia, actuation specification or redistribution grant | Blocked; keep the illustration distinct |
| LimX Luna, HU_L04_01, 27 joints | 39 links, source inertias and 39 collision shapes; Apache-2.0 plus NOTICE | Serial URDF differs from the parallel-linkage MJCF; small IMU inertia magnitude warning; no task policy | Source description ready with those limits |
| Unitree H1-2, 51 joints with hands | 58 links, source inertias and 48 collision shapes; BSD-3-Clause | Twelve finger mimic relations; fixed logo and sensor frames omit inertias | MuJoCo requires actual mimic equalities; Bullet blocked until equivalent constraints are implemented |
| Unitree H2, H2.urdf, 31 joints | 37 links, source inertias, 23 collision shapes; BSD-3-Clause | Open-chain model differs from H2_loop; fixed sensor frames omit inertias | Source description ready |
| LimX Oli, HU_D04_01_with_hand, 53 joints | Source inertias and joint limits; Apache-2.0 | Matching URDF contains only two collision shapes; most body and hand collision geometry is absent. The manufacturer's 31-joint MJCF is a different configuration | Blocked for this exact configuration |
| BXI Elf2, elf2_dof25, 25 joints | 27 links, source inertias and 26 collision shapes; Apache-2.0 | Fixed visual-only logo has no inertia; no identified motor dynamics or task policy | Source description ready |
| Unitree R1, R1.urdf, 26 joints | 41 links, source inertias and 35 collision shapes; BSD-3-Clause | Fixed ankle rod/linkage joints retain ignored limit fields; selected URDF is a serial approximation | Source description ready with the source linkage limitation |
| IIT ergoCub SN003, 57 joints | 205 links including many fixed sensor/skin frames; source inertias and 67 collision shapes; BSD-3-Clause | URDF actuator effort/velocity caps are `1e9`; source parameter CSV leaves effort blank | Geometry preserved, actuator execution blocked |
| BamBot v0, 15 joints | Source arm inertias and geometry; Apache-2.0 | Base, three drive motor links and three wheels lack inertias; drive-wheel collision geometry is absent | Blocked for whole-robot dynamics |
| Halodi / 1X EVE R3, 23 joints | Historical URDF with inertias and 45 collision shapes; robot package Apache-2.0, qb_hand meshes BSD-3-Clause | Moving-joint effort and velocity are `-1`, an unknown/unlimited source sentinel. Original manufacturer's repository no longer resolves; the versioned robot-descriptions preservation fork was inspected | Blocked until physical actuation limits are documented |

## Exact original sources

- H2, H1-2 and R1: [Unitree ROS, revision de7f712acbe0b9dde77ca4e1c35183396c2a9b82](https://github.com/unitreerobotics/unitree_ros/tree/de7f712acbe0b9dde77ca4e1c35183396c2a9b82/robots). Source model files and their root licence are packaged unchanged.
- Luna: [LimX Luna description, revision e49a9a800409411a956cee4afbed82346061e7cf](https://github.com/limxdynamics/luna-description/tree/e49a9a800409411a956cee4afbed82346061e7cf). The source NOTICE is retained.
- Oli: [LimX humanoid description, revision cfbacf6a8bf0e52f7fac98dcd34eedac0b9e9d30](https://github.com/limxdynamics/humanoid-description/tree/cfbacf6a8bf0e52f7fac98dcd34eedac0b9e9d30/HU_D04_description).
- Elf2: [BXI robot models, revision a190d0f428b30ab92fa578f60085003691e3053d](https://github.com/bxirobotics/robot_models/tree/a190d0f428b30ab92fa578f60085003691e3053d/elf2_dof25).
- ergoCub: [IIT ergoCub software, revision 5cb3c36b480f32833b7df599bd5547ebbeabcd37](https://github.com/icub-tech-iit/ergocub-software/tree/5cb3c36b480f32833b7df599bd5547ebbeabcd37/urdf/ergoCub/robots/ergoCubSN003). [The source actuator parameter CSV](https://github.com/icub-tech-iit/ergocub-software/blob/5cb3c36b480f32833b7df599bd5547ebbeabcd37/urdf/creo2urdf/data/common/ERGOCUB_joint_all_parameters_SN003.csv) has an empty `effort_limit` column. The old robot-descriptions pin v0.7.7 is for SN002 and does not contain SN003; it was not substituted.
- BamBot: [Tim Qian's BamBot, revision 04d902653794f9f72eeabb09ec90a9af8e397c5b](https://github.com/timqian/bambot/tree/04d902653794f9f72eeabb09ec90a9af8e397c5b/website/public/URDF).
- EVE R3: [Preserved Halodi robot models, revision 5d1d5eb3c15c9979f94b9611142158b9d80127ba](https://github.com/robot-descriptions/halodi-robot-models/tree/5d1d5eb3c15c9979f94b9611142158b9d80127ba). The robot and hand subpackages have separate licence texts. EVE R3 is not NEO.
- Calvin: [Manufacturer product page inspected](https://en.wandercraft.eu/calvin), plus robot-descriptions indexes and targeted Calvin/Wandercraft URDF, MJCF and repository searches. No downloadable physical description or redistribution licence was found in that scope. This does not establish the absence of a private manufacturer model.

## Validation and important source discrepancies

All six packaged URDF descriptions pass cadgen 0.7.5 validation with zero errors and resolved referenced meshes. Warnings are preserved, not repaired by guessed parameters:

- H2: source `<mujoco>` extension and a legal joint/link name collision for `camera`.
- H1-2: source `<mujoco>` extension. The twelve mimic relations are a runtime compatibility requirement, not a validator failure.
- R1: source extension, limits on fixed linkage joints, and the recorded source warnings. Limits on fixed joints are ignored by URDF consumers.
- Luna: source extension and an IMU inertia magnitude warning relative to its small primitive geometry. Its source tensor is positive definite and remains unchanged.
- Elf2: no validator issues.
- ergoCub: material elements inside collision elements and fixed-axis source conventions account for its warnings. Physical actuator rating completeness is an additional audit gate even though the XML is structurally valid.

The published Unitree MuJoCo H2 XML was inspected separately. Its pelvis does not contain an explicit inertial block and can receive geometry-derived mass under default compilation. This is not substituted for the complete inertial values in the chosen H2 URDF. The source URDF also carries a `meshdir="meshes"` extension while its filenames already begin `meshes/`; a consumer must resolve that path duplication without changing source physical data.

No negative or nonphysical full inertia eigenvalues were found in the inspected source tensors. This confirms algebraic plausibility only. Default geometry and scale were visually checked for H2 in the CAD Viewer; all-joint spatial sweeps and task-controller validation for the other source descriptions remain unverified.
