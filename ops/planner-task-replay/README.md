# Conceptual task replay in the Robot integration diagnostic

Requested by Javier on 24 December 2026. Draft for independent review: nothing is merged or published, and no production, master, payments, prices or entitlements are touched. It supersedes Codex's prototype `codex/planner-task-replay` (commit `80c892b5`, kept in the branch history). That prototype stored the scene as JSON in an assumption, read the current case and drew a single straight transfer.

## What it is

Each issued diagnostic can carry one scene: a simplified top-down layout of one task with one option. The scene includes:

- the area and the stations;
- a path with waypoints, or a fixed base;
- the stated robot envelope;
- up to twelve box obstacles.

The only check is geometric and conservative (review R1, 24 December 2026). It has three results: `conflict`, `indeterminate` and `no_conflict_in_simplified_geometry`. Either of the first two blocks playback. No result certifies safety or physical feasibility.

- **Mobile transfer.** Along each segment the stated envelope (half width, margin behind, margin ahead) sweeps an oriented rectangle. It runs from the segment start minus the margin behind to its end plus the margin ahead, and is tested against each obstacle by separating axes. At every waypoint the robot may turn on the spot, so a disc is swept whose radius is the distance to the farthest corner, `hypot(half_width, max(ahead, behind))`. An obstacle inside a rectangle or a turning disc is a conflict, and so is any part of either leaving the area. Consecutive points closer than 5 cm are refused.
- **Fixed station.** `envelope.base_radius` is required, and the base is occupied space. Each of the following is a conflict:
  - an obstacle touching the base;
  - a station inside the base;
  - a station beyond the stated reach;
  - the straight tool path within the stated clearance of an obstacle;
  - the base leaving the area.

  Any other obstacle within reach plus clearance is `indeterminate`, because joint motion is not modelled. It adds the physical test "verify the arm path near …".

The scene never carries or derives cycle times, throughput, capacity, payload, stability, stopping distances or safety. Unknown fields such as `cycle_time_s` are refused. The animation pace is fixed and labelled as such.

- **Robot classes and patterns.** Humanoid, mobile manipulator and AMR for mobile transfer. Humanoid, mobile manipulator, cobot and industrial robot for a fixed station.
- **Visual models.** Only the nine verified local models in `simulators/assets/models/`, humanoids only, shown with their licence. Every other class uses a generic shape labelled as such. Geometry comes from the envelope fields, never from the mesh.
- **Evidence and hypothesis.** Each measurement group (area, layout, envelope, obstacles) records its basis and source. The groups are classed as follows:
  - Measured on site or a site drawing are evidence.
  - A supplier document is a supplier statement, not a test.
  - An assumption or synthetic data is a hypothesis.
- **Physical tests.** The list is generated from the pattern, the robot class, every hypothesis and every conflict, followed by the analyst's additions.
- **Local edits are hypotheses.** In the viewer, every measurement group whose values differ from the report becomes a local hypothesis (`assumption`, "Local edit in this browser; the report keeps its frozen value"), whatever its frozen basis (`localVariant` in the model). The ledger then shows the report's measurement in a separate "Report version" column. The local editor cannot set a basis or a source.
- **Binding.** At final validation the scene must name the task as `{key: "priorities[n]", title}` and the option as `{key: "alternatives[n]", title, configuration}`, and these must be unambiguous. The following are refused:
  - a key that names no entry;
  - a title that differs from the entry at that key;
  - a title repeated in the release (case and spacing ignored);
  - an alternative without an exact configuration, or with one different from the scene's;
  - a robot class that differs from the alternative's approach.

  Text alone never binds.
- **Scene or justified absence.** From 24 December 2026 (`TASK_REPLAY_REQUIRED_FROM`, the release's `created_at`), every new release must carry exactly one of two sections. One is `task_replay`. The other is `task_replay_absence`, with a reason of at least 20 characters and a list of the measurements still pending. Final checks and delivery refuse a release that has neither, and saving refuses one that has both. Issued releases and drafts created earlier keep their rules. The PDF renders the scene chapter or a "Conceptual task simulation: not included" chapter, in the report language.
- **Autonomous flow.** It never receives authorised site measurements, so it never writes a scene. Both sections are left out of the model's output schema. `checkGenerated` replaces any scene with the fixed justified absence `AUTOMATED_ABSENCE` and saves the result back.
- **Jobs verified before the rule (review R2).** A job already in `deliver` whose content has no absence is never re-fingerprinted. If its release is already issued, it finishes as `done`. Otherwise it returns once, in a controlled way, to `verify` with the absence added:
  - no error and no model call;
  - calls, reservations, attempts, deadline and evidence are kept;
  - the previous fingerprint is kept in `replay_reverification`.

  Only the new independent verification sets `verified_sha256` again, and the job then delivers exactly once.

  Before migrating (review R3), the job must have a previous fingerprint, that fingerprint must match the content received, and no earlier migration may exist. Otherwise delivery stops with a specific error: `replay_migration_unverified`, `replay_migration_fingerprint_mismatch` or `replay_migration_repeated`. The stored payload, the calls and the reservations stay untouched for review, and nothing is re-fingerprinted. A job in `verify` gets the absence before its fingerprint is taken. In the final check, an empty string, a blank string, an empty object or `null` never counts as an absence or a scene.

## Where it lives

- **Contract.** `simulators/assets/task-replay/model.mjs` is pure and shared by the Worker and the browser. It holds the validation, the check, the ledger, the tests, the EN/ES labels and two synthetic examples.
- **Viewer.** `simulators/assets/task-replay/view.js` uses Three.js r180, already vendored. It provides:
  - play, pause and restart, plus orbit and tilt;
  - a 2D SVG plan, which is also the fallback without WebGL;
  - an EN/ES switch;
  - a local editor of measurements and obstacles. Its changes stay in the browser and are never saved or sent.
- **Release.** The sections `task_replay` (kind `replay`) and `task_replay_absence` (kind `replay_absence`) sit in `RELEASE_SECTIONS` (`server/src/planner/release.js`). The issued release is immutable through the existing triggers, so the scene is frozen per report. This needs no migration and no new item kind.
- **Access.** The existing route `GET /v1/planner/cases/<case>/releases/<release>` decides access: the owner of the case, with its Planner right active. The case view only adds the boolean `has_task_replay` to each issued release.
- **App.**
  - Route: `#planner/<case>/replay/<release>[?lang=es]`, plus `.../replay/example` for the synthetic examples.
  - The Diagnostic tab links each release that has a scene.
  - The operator release form gets a JSON field with "Insert the synthetic example" and "Preview", plus the reason and the pending measurements for an absence.
- **PDF.** A chapter in the report language: terms, task, option, class, model, area, check result, ledger, physical tests and the private link. The link is `https://whyhumanoid.com/app/#planner/<case>/replay/<release>`, with `?lang=es` for Spanish reports. It carries no geometry. Without a scene the PDF does not change.

## Example loads: NVIDIA SimReady (26 December 2026)

Javier asked for realistic objects. Codex prepared the prototype and verified it (Drive bundle, SHA-256 `04bb3519…8850`). It is integrated over `7282182b`.

- **Where they appear.** Only in the synthetic examples (`#planner/<case>/replay/example`): a cardboard box (`box_cube_a06`, about 413 × 414 × 418 mm) and a plastic crate (`storage_crate_plasticBlack_a01`, about 402 × 601 × 227 mm). They never appear on the frozen scene of a report. They change no report, no case record and no D1 table.
- **The files.** Two GLB files (135 KB and 724 KB) in `simulators/assets/task-replay/cargo/`, with the CC BY 4.0 licence text. Each is downloaded only when its load is selected.
- **Credit.** The interface credits NVIDIA SimReady, links the pinned revision and the licence, and says that the materials are simplified.
- **Provenance.** `tools/simready/` holds the audit, `USD.sha256`, the file listings, the download, conversion and validation scripts, and the regeneration procedure. The roughly 90 MB of USD originals stay outside the repository.
- **Dimensions, zoom and playback.**
  - The user can enter the three outer dimensions in mm, from 50 to 1500. This is a local visual scale that may distort details and is cleared on every change of example, language or layout.
  - With incomplete or out-of-range values the original size is shown. When the download fails, the block is kept.
  - Close-up, play, pause and restart work as in the rest of the viewer.
- **Missing data and the next physical test.** Without measurements, the viewer says that site measurements are missing. It always says that the layout check does not include the load, and that grip and retention must be tested with the real load before moving it. The next test, per the bundle: measure the loaded package, its mass, centre of gravity, deformation and clearances; then test grip, retention and release with the real part in a guarded cell under technical supervision.
- **Visual GLB versus physical USD.** The GLB represents geometry only. The physical properties in the USD originals (mass, collision approximation, friction) are recorded in `audit.json` as the source authored them. They are not used and not validated. No Isaac run, grasp, collision, performance or safety result is implied.

## Tests

- `node --no-warnings --test tools/test-task-replay.mjs` (in CI, 12 tests). Besides the contract, ledger, labels and verified models, it covers the negative cases of review R1:
  - an obstacle on the outer side of a turn;
  - the margin behind a segment start;
  - a turning disc leaving the area;
  - an obstacle on the base, a station in the base, and an obstacle within reach (indeterminate);
  - a missing base radius and too-close points;
  - local edits of measured groups;
  - every binding failure, including duplicates;
  - an absence without a reason or without pending measurements.
- `server/test/planner-task-replay.test.js` (in `npm test`, 6 tests), with real routes and synthetic data:
  - a new release with neither section is refused at final check and delivery; one with both is refused at save; a weak absence is refused; a valid absence delivers;
  - a release created before the cut-off delivers without either section, and its PDF has no simulation link;
  - nine binding failures through the operator route, then a valid binding;
  - the autonomous flow writes the absence and the model schema has neither section;
  - validation and refusal of invented fields;
  - freezing, including owner edits that leave the scene unchanged;
  - the PDF link;
  - negative access from another account, signed out, and from a case without the delivered diagnostic;
  - the scene and absence PDF chapters in English and Spanish.
- `server/test/report-automation.test.js`: an autonomous delivery carries `AUTOMATED_ABSENCE` and no scene. Three R2 regressions:
  - a legacy job in `deliver` returns to `verify` without an error or a call, survives two failed verifications, keeps its budget and deadline, delivers once, and later runs duplicate nothing (this test fails on the previous code);
  - a legacy `deliver` job with its release already issued finishes without re-verification;
  - legacy and new jobs in `verify` deliver once with the absence.

  Three R3 regressions follow, one per error code: a missing fingerprint, content changed against its fingerprint, and a second migration after the absence was lost. Each stops delivery with its specific error. Nothing is delivered or verified, and the payload is kept byte for byte. All three fail on the previous code.
- `node tools/verify-task-replay.mjs [--shots <dir>]`, in a real browser:
  - 390 and 1280 px, the link from Diagnostic, the frozen label, terms, ledger and tests;
  - play, pause and restart, the editor conflict and reset, and no requests from the editor;
  - a measured area edited locally becomes "Local hypothesis", with the frozen measurement shown apart, and the editor has no basis or source fields;
  - a reset straight after an edit, a scene replaced straight after an edit and leaving straight after an edit are never overwritten by the pending update (60 checks in all);
  - Spanish, the EVE R3 example with its licence and the cobot station;
  - teardown, the fallbacks without permission and without WebGL;
  - another account, a signed-out visitor, and no script errors.

## Not done (pending decisions)

- **Autonomous diagnostic flow.** It states the justified absence and never generates a scene. A scene needs authorised site measurements.
- **Operator view with a real passkey.** It is not covered. The browser check does not sign in as an operator, because that would need a real passkey ceremony, and authentication is unchanged. The operator flow is tested through the real routes with the synthetic operator session of `server/test/helpers.js` (`operatorSignIn`): saving, final check, PDF generation and delivery, with a scene, with an absence and with every refusal. The form fields and the "Preview" button have not been exercised in a browser.
- **Worker deployment.** It needs Javier's authorised Mac; this branch does not deploy anything.
- **SimReady loads.** Not on frozen scenes or in the PDF, and no Isaac or USD physics, until a separate decision.
- **Queue calculation.** The Envases del Tajo case is second phase and not included.
- **Return after sign-in.** A signed-out visitor sees nothing. Returning to the deep link after sign-in follows the app's existing behaviour, which this change does not alter.

## Estimated effort per report

These are inferences, not measurements. With a site drawing or authorised dimensions:

- 30 to 60 minutes of analyst work to write the scene, check the binding and read the generated tests;
- 1 to 2 hours if the dimensions must be taken from photos or video, with every derived value marked as an assumption.

Rendering and the PDF are automatic. Hosting costs nothing extra: static assets and no new storage.
