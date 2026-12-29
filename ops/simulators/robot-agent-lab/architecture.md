# Robot Agent Lab: follow-on architecture (not enabled)

WH-RAL-20261229, section 6. This note describes what a later phase would need. Nothing here is built, configured or switched on by this PR: no model endpoint, no paid inference, no server code, no D1 table, no Worker route, no Planner write and no Benchmarks entry.

## What exists now, and its boundary

- One DOM-free contract (`simulators/assets/robot-agent-lab/contract.js`) shared by the browser and Node. A task revision is content-addressed; an episode is one task revision, one actor and a bounded budget; every trial is a fresh reset; hidden inputs stay out of observations until the end; imports are validated and verdicts recomputed.
- Three adapters: grip (Rapier, 1 to 16 N, hidden friction), G1 delivery inspection (recorded MuJoCo runs, unchanged Humanoid Skills evaluator) and pallet dispatch (illustrative process model).
- Actors are humans in the browser, deterministic rules shipped with the page, and recorded decisions imported as JSON lines through the offline bridge (`tools/robot-agent-lab-bridge.mjs`). The bridge accepts numbers or enums only; it never runs code, calls a model, opens a socket or touches a robot.
- Every decision happens between trials (grip, dispatch) or between evidence reveals (G1). No actor acts inside a running trial.

The follow-on items below each break one of these boundaries on purpose, so each needs its own decision, review and tests.

## 1. Decisions inside a continuous episode

Today an action is one number per trial. A continuous episode would let an actor act at a fixed control rate inside one trial (for example 20 Hz grip force updates during the lift).

- Contract: an `actionSchedule` per task revision (rate, first and last permitted step, maximum actions), and an `observationAt(step)` that returns only the declared channels at that step. The engine runs to the next decision step, pauses, and resumes only after a validated action or a declared default (hold last action) on timeout.
- Determinism: the episode record keeps the full ordered `(step, observation digest, action)` list; replay must reproduce the same engine frames bit for bit on the same build, or the import is `unverifiable`.
- Timing: simulation time, playback speed and wall time stay separate, as now. A slow actor stretches wall time only; the simulation clock advances by `dt` per step regardless.
- Risk: the action interface becomes a controller. Rate, range and count limits are part of the task revision, and a changed limit is a new revision.

## 2. Camera and depth observations

- Rendered RGB or depth from the engine scene at a declared resolution, intrinsics and rate, produced inside the worker. Images are observations, never stored in the episode by default: the record keeps their digests and the render settings so a reviewer can regenerate them.
- Hidden-input leakage: a camera can reveal what the task hides (for example a friction-coded colour). Each task revision lists which scene properties are visible to the camera and a test renders the scene with hidden values swapped and asserts identical images.
- Cost: rendering 128 × 128 depth at 20 Hz for 3 s is 60 frames per trial; acceptable in a worker, but a batch suite needs a frame budget per episode.

## 3. Generated controllers, isolated, with separate evaluators

If an actor may submit a controller (code) rather than actions:

- Isolation: submitted code runs only in a sandbox with no network, no file system, no clock beyond the simulated one, fixed memory and CPU limits, and a hard step budget. In the browser this means a dedicated worker from a blob with a restrictive CSP and no `fetch`; on a server, a separate process or VM with seccomp-style limits. The current CSP allows `unsafe-eval` only under `/simulators/` for Emscripten; a code-submission feature would need its own reviewed policy, not a widening of that one.
- The evaluator never runs in the same context as the controller. The controller emits actions; the engine and the grader run in a context the controller cannot read or write, and the grader reads only engine state.
- Records keep the controller's digest and size, never its source by default; publishing source needs the submitter's explicit consent.
- Abuse: infinite loops, memory exhaustion and attempts to read hidden inputs from timing. Each is a test case with an expected `interrupted` or `invalid` status, distinct from a completed failure.

## 4. Held-out cases

- The 30-case grip suite is public and seeded, so it measures behaviour, not generalisation. A held-out set would be generated from a private seed, stored outside Git, and served one case at a time with its hidden inputs withheld until the episode ends.
- Rotation: a held-out set is retired once its seed or cases are published; results stay tied to the set's identifier.
- Results on public and held-out sets are reported separately and never averaged together.

## 5. Trusted cost accounting

If a future actor is a paid model:

- Costs are measured by the system that pays (provider usage records), not self-reported by the actor. The episode record would carry `usage` fields signed or receipted by the server: tokens in and out, requests, wall time and currency amount.
- A daily and per-episode budget is enforced before each request, with the same lease-and-reconcile pattern the newsletter sync uses, so a crash cannot double-spend.
- Enabling any paid inference is Javier's decision and is out of scope here. This PR enables none.

## 6. Authenticated, optional Planner import

Today "Copy for Planner" puts plain text on the clipboard and links to `/planner/`; nothing is written anywhere.

- A later import would be an explicit action inside the authenticated app, on a project the owner selects, using the existing Planner draft path (`planner:draft` scope for agents). The lab page itself would never hold credentials or write.
- The imported item is the structured brief (purpose, configuration, trials, denominators, failures, procedure, limits, pilot questions) with its task revision ID and episode IDs, marked as a simulated test description, never as evidence of a supplier result.
- Retention follows the Planner's existing rules; the lab keeps nothing server-side.

## 7. Publishing criteria for Benchmarks

The Robotics Evaluation Atlas lists results from public sources as recorded. A lab result would qualify only if all of these hold:

- a frozen, versioned protocol (task template and revision, engine build, thresholds, budget, case set) with a public identifier;
- a held-out or otherwise fixed case set, with denominators and every failure retained;
- actor identity verifiable to the level claimed (built-in rule, signed submission, or self-reported, labelled as such);
- results recomputed by the evaluator from the record, not taken from the submitter;
- a comparability group: results compare only within the same protocol revision and measure.

Until a separate decision, the lab links to the Benchmarks method and does not write to the benchmark catalogue.

## Costs, isolation, abuse, retention and evidence (summary)

| Concern | Now | Follow-on requirement |
|---|---|---|
| Compute | Browser only; Rapier and MuJoCo load on demand | Frame and step budgets per episode; server batches need quotas |
| Money | None | Provider-measured usage, enforced budgets, explicit enablement by Javier |
| Isolation | No submitted code; bridge accepts numbers and enums | Sandboxed controllers, separate evaluator context, own CSP review |
| Abuse | Size, schema, order, range and version checks on import | Plus loops, memory, timing probes, rate limits per account |
| Retention | Nothing leaves the browser; downloads are the user's | Server-side records only with consent, with a stated retention period |
| Evidence | Records carry IDs, versions, seed, engine build, thresholds, decisions, measurements and first failing sample | Plus signed usage, controller digests, held-out set identifiers |
