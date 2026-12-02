# Physical robot source contract

Updated: 2026-12-02.

The original Calvin illustration and the nine Open Robots appearances are not physical robot descriptions. `simulators/assets/physical-models/index.json` records physical source availability for those exact ten choices. It distinguishes a source description from an executable task controller and from a validated real robot.

## Available source descriptions

The following exact versions have their unchanged source URDF, referenced STL meshes, per-mesh collision vertices and licence packaged locally:

| ID | Source configuration | Source description | Actuation caveat |
|---|---|---|---|
| `unitree_h2` | H2.urdf, 31 moving joints | Unitree's open-chain H2 description | No calibrated motor dynamics or task policy supplied |
| `unitree_h1_2` | h1_2.urdf, 51 moving joints including hands | Unitree H1-2, not the handless 27-joint variant | Twelve finger mimic constraints must be modelled; do not drive them as independent motors |
| `unitree_r1` | R1.urdf, 26 moving joints | Unitree R1 | Parallel ankle rods are fixed in the selected serial URDF |
| `limx_luna` | HU_L04_01.urdf, 27 moving joints | LimX Luna serial URDF | Separate upstream MJCF carries parallel ankle/waist linkages; do not silently claim this URDF includes them |
| `bxi_elf2` | elf2_dof25.urdf, 25 moving joints | BXI Elf2 | No task policy or calibrated actuator dynamics supplied |

The small `ergocub_sn003` source package is also preserved for audit and geometry inspection. Its actuator execution is blocked: its 57 moving joints use URDF effort and velocity caps of `1e9`, while the linked source generator CSV leaves `effort_limit` blank. These values cannot stand in for physical motor ratings.

Calvin, Oli's matching 53-joint hand configuration, BamBot v0 and EVE R3 remain blocked for the source gaps listed in the index. Their incomplete packages are not silently replaced by the generic humanoid, by a different robot generation or by geometry-derived masses.

## `physical-model-v1`

Each prepared `manifest.json` preserves:

- Identity, exact source revision and path, source URL, licence and browser asset base.
- Original root link, link names, mass, centre-of-mass origin, full symmetric inertia tensor and inertial-frame orientation.
- Separate collision and visual geometry, each with its own link-relative origin. Mesh scale is the source scale, never normalization to a display height.
- Joint parent/child frames, type, axis, limits, dynamics and any mimic relation.
- Asset path, URL, byte length and SHA-256, with the original URDF copied byte for byte as `model.urdf`.
- Missing-data records. Absent physical values stay null. Negative source limit sentinels and permissive placeholder caps are not converted into physical ratings.

URDF's specified defaults are permitted and documented: omitted origin is identity, omitted joint axis is `[1, 0, 0]`, and omitted mesh scale is `[1, 1, 1]`. These frame conventions do not provide missing mass or motor data.

`geometry.vertexData` points to deduplicated vertices read from the original collision STL, encoded as little-endian float32 XYZ triples. The original STL remains available. A runtime that takes their convex hull must disclose that engine approximation; the vertex set is not evidence that the source mesh was already convex or that contacts were calibrated.

## Runtime requirements

1. Select the same source model by ID and revision on each engine. Different hand variants, robot generations, normalized appearances and closed-linkage variants are not interchangeable.
2. Read mass, full inertia, centre of mass and transforms from the manifest. For Bullet, rotate into principal inertia axes without dropping off-diagonal terms, and transform output back into the original link frames.
3. Keep fixed sensor frames and fixed visual-only logos separate from physical links with missing inertias. Fixed frames may be merged into their parent; never assign them an invented mass. Robot visual and collision geometry must not trigger automatic mass inference.
4. Preserve mimic and closed-loop constraints, or block the incompatible model/engine pair. The H1-2 hand has twelve explicit mimic relations.
5. Ideal torque motors bounded by source effort limits are an explicit experiment/controller choice. They are not identified motor dynamics. Contact materials and floor conditions are experiment inputs, not manufacturer calibration data.
6. Robot state during integration must result from the chosen engine and motor inputs. Do not prescribe a root path, teleport links, weld an object after a visual reach, or apply a hidden external force to complete a task.
7. Task availability requires a separate controller and test result. A compiled robot model does not establish walking, dragging or floor pickup success.

## Verification

`build-manifest.py` reads and packages URDF data; it does not author or modify URDF. Each of the six prepared URDFs was checked with `cadgen 0.7.5`, with all referenced meshes resolved and no validation errors. The source warnings remain documented in `source-audit.md`. Full inertia eigenvalues and triangle inequalities were checked independently without substituting new values.

The H2 source model was also compiled with MuJoCo 4.0.1 and visually inspected at its original scale in the local CAD Viewer. Full per-joint viewer sweeps of every prepared model have not been completed. Structural checks are not spatial or real-world validation.

The scoped audit receipts and unchanged downloads are kept outside the published repository under the local `outputs/simulators-real-physics-2026-12-02` evidence directory. No source download URL, model licence or required notice is replaced by this document.
