# Conceptual task replay in the Robot integration diagnostic

Requested by Javier on 24 December 2026. Draft for independent review: nothing is merged or published, and no production, master, payments, prices or entitlements are touched. It supersedes Codex's prototype `codex/planner-task-replay` (commit `80c892b5`, kept in the branch history). That prototype stored the scene as JSON in an assumption, read the current case and drew a single straight transfer.

## What it is

Each issued diagnostic can carry one scene: a simplified top-down layout of one task with one option. The scene includes:

- the area and the stations;
- a path with waypoints, or a fixed base;
- the stated robot envelope;
- up to twelve box obstacles.

The only check is geometric: it tests whether the stated envelope overlaps an obstacle or leaves the area, and whether a station lies outside the stated reach. A conflict blocks playback. The absence of a conflict says nothing about physical feasibility.

The scene never carries or derives cycle times, throughput, capacity, payload, stability, stopping distances or safety. Unknown fields such as `cycle_time_s` are refused. The animation pace is fixed and labelled as such.

- **Robot classes and patterns.** Humanoid, mobile manipulator and AMR for mobile transfer. Humanoid, mobile manipulator, cobot and industrial robot for a fixed station.
- **Visual models.** Only the nine verified local models in `simulators/assets/models/`, humanoids only, shown with their licence. Every other class uses a generic shape labelled as such. Geometry comes from the envelope fields, never from the mesh.
- **Evidence and hypothesis.** Each measurement group (area, layout, envelope, obstacles) records its basis and source. The groups are classed as follows:
  - Measured on site or a site drawing are evidence.
  - A supplier document is a supplier statement, not a test.
  - An assumption or synthetic data is a hypothesis.
- **Physical tests.** The list is generated from the pattern, the robot class, every hypothesis and every conflict, followed by the analyst's additions.
- **Binding.** At final validation the scene must name exactly one task priority and one alternative of the same release, and its robot class must match that alternative's approach.

## Where it lives

- **Contract.** `simulators/assets/task-replay/model.mjs` is pure and shared by the Worker and the browser. It holds the validation, the check, the ledger, the tests, the EN/ES labels and two synthetic examples.
- **Viewer.** `simulators/assets/task-replay/view.js` uses Three.js r180, already vendored. It provides:
  - play, pause and restart, plus orbit and tilt;
  - a 2D SVG plan, which is also the fallback without WebGL;
  - an EN/ES switch;
  - a local editor of measurements and obstacles. Its changes stay in the browser and are never saved or sent.
- **Release.** The optional section `task_replay` (kind `replay`) sits in `RELEASE_SECTIONS` (`server/src/planner/release.js`). The issued release is immutable through the existing triggers, so the scene is frozen per report. This needs no migration and no new item kind.
- **Access.** The existing route `GET /v1/planner/cases/<case>/releases/<release>` decides access: the owner of the case, with its Planner right active. The case view only adds the boolean `has_task_replay` to each issued release.
- **App.**
  - Route: `#planner/<case>/replay/<release>[?lang=es]`, plus `.../replay/example` for the synthetic examples.
  - The Diagnostic tab links each release that has a scene.
  - The operator release form gets a JSON field with "Insert the synthetic example" and "Preview".
- **PDF.** A chapter in the report language: terms, task, option, class, model, area, check result, ledger, physical tests and the private link. The link is `https://whyhumanoid.com/app/#planner/<case>/replay/<release>`, with `?lang=es` for Spanish reports. It carries no geometry. Without a scene the PDF does not change.

## Tests

- `node --no-warnings --test tools/test-task-replay.mjs` (in CI): contract, check, ledger, tests, binding, labels and verified models.
- `server/test/planner-task-replay.test.js` (in `npm test`), with real routes and synthetic data:
  - validation and refusal of invented fields;
  - binding;
  - freezing, including owner edits that leave the scene unchanged;
  - the PDF link;
  - negative access from another account, signed out, and from a case without the delivered diagnostic;
  - the Spanish PDF.
- `node tools/verify-task-replay.mjs [--shots <dir>]`, in a real browser:
  - 390 and 1280 px, the link from Diagnostic, the frozen label, terms, ledger and tests;
  - play, pause and restart, the editor conflict and reset, and no requests from the editor;
  - Spanish, the EVE R3 example with its licence and the cobot station;
  - teardown, the fallbacks without permission and without WebGL;
  - another account, a signed-out visitor, and no script errors.

## Not done (pending decisions)

- **Autonomous diagnostic flow.** It does not yet generate scenes. A scene needs authorised site measurements; without them, only a scene marked as hypothesis is defensible.
- **Operator preview.** It is not covered by the browser check, because it needs the passkey-gated operator session. The server validation is covered.
- **Return after sign-in.** A signed-out visitor sees nothing. Returning to the deep link after sign-in follows the app's existing behaviour, which this change does not alter.

## Estimated effort per report

These are inferences, not measurements. With a site drawing or authorised dimensions:

- 30 to 60 minutes of analyst work to write the scene, check the binding and read the generated tests;
- 1 to 2 hours if the dimensions must be taken from photos or video, with every derived value marked as an assumption.

Rendering and the PDF are automatic. Hosting costs nothing extra: static assets and no new storage.
