# Operation evidence in the Deployment Planner

OpenCV visual reference recognition, requested 14 December 2026: [behavior, provenance, runtime and verification](opencv.md). This adds local pattern matching alongside the separately attributed OpenAI interpretation; no schema migration is required.

Updated: 2026-12-03. Implementation candidate; off by default. This document is not a deployment receipt.

## User journey

Operation evidence is a paid Planner section, using the existing subscription, internal access or delivered-diagnostic entitlement. Existing prices and rights are unchanged. Each original is linked to a task, with recording context and sample coverage. The browser opens images/video locally (150 MB, 30 minutes maximum), fingerprints the original and saves metadata. Reopening requires the matching file. The original, audio, image bytes and selected frames are never saved in D1, Git or exports.

The user may capture up to four JPEG frames per analysis. A separate, explicit disclosure and action sends these frames, task description and source context to the existing server-side OpenAI adapter. No external media URLs are fetched. Analysis is bounded and shares the assistant's atomic account/service call and token budget; the input reservation additionally accounts for image tokens. The provider may retain data according to its account controls. `store:false` is not a zero-retention guarantee.

AI observations are drafts, tied to validated supplied frame indices and times. Saving is explicit. Review does not change `ai_interpretation` into a measurement. Submitted text, source, times and provenance are immutable; reject and add a manual correction. Manual complete accepted cycles require positive video intervals and an explicit accepted-result check. Observations and scenarios are private, available to the planning assistant only after the normal question consent and to agents only through the existing per-case read grant. A working source can be removed with all its dependent observations and scenarios; submitted/approved scopes and issued reports retain their original evidence revision. Case revisions and history apply to writes; issued professional releases remain immutable.

## Capacity and physical simulation

Capacity scenarios use reviewed, non-overlapping manual cycles from one source as a sample baseline. The robot's cycle, additional blocked/intervention seconds per cycle, availability, accepted fraction, scheduled hours and period demand are separately supplied assumptions. Capacity is:

`scheduled hours * 3600 * availability / (robot cycle seconds + additional blocked seconds per cycle) * accepted fraction`

Do not include the same interruption both in availability and in per-cycle blocked time. The unit is an accepted task cycle as defined by the task, not automatically a physical product. Unknown remains null and produces `not_estimable`; zero availability/quality legitimately produces zero capacity. A sample is not a representative shift. Saving creates a dated snapshot with source fingerprint, reviewed intervals, input assumptions and case revision. Recalculate after evidence changes. No monetary saving or ROI is inferred.

The private JSON handoff includes evidence, scenarios and missing physical simulation inputs. It does not construct a digital twin or run robot physics. Calibrated geometry, exact robot/end-effector model, object properties, constraints, a controller and acceptance protocol are still needed for Isaac Sim, MuJoCo or another engineering workflow. No robot is controlled, trained or safety-approved by this feature.

## Data and access

Migration `0012_planner_vision.sql` adds `planner_vision_records`, its case index, and submitted-scope snapshots in `planner_vision_scopes`. The hardcoded idempotent equivalent is in `server/src/planner/vision/schema.js`. Apply via the existing authenticated schema path `/v1/admin/schema/planner-vision`, operation `schema-0012`. The import workflow accepts this operation without reading a workbook. Dry run is read-only. Source metadata and observations never enter public catalogue snapshots or public exports.

All `/v1/planner/cases/<id>/vision*` routes require the owner's browser session and an active Planner right. Another account receives the same 404 as a missing case. API keys cannot perform analysis/writes. The existing granted agent read view includes saved evidence, not original media. Every response is private/no-store. Maximum 200 evidence records per case. Images must be small JPEGs with server-checked dimensions and bounded payload; image URLs and arbitrary file inputs are rejected. Raw inputs/provider bodies are not logged.

## Deployment sequence

1. Review and merge through the normal PR and CI process. Build the production and TEST bundles with `ops/worker-deploy.md`; preserve runtime, existing secrets and unrelated settings.
2. Install TEST code with `PLANNER_VISION_ENABLED` absent/false. Use schema-0012 dry run, apply and repeat (all objects existed).
3. Install the reviewed app-scoped CSP override from `ops/security/csp-policy.json`, `planner`, only on `/app/` and `/app/index.html`. It permits local `blob:` image/video sources. It adds no script, frame, network or camera permission. The existing general, market and simulator policies stay unchanged. Git policy edits alone do not install headers.
4. Enable `PLANNER_VISION_ENABLED=true` only after the schema exists. AI analysis also requires the existing assistant flag and configured provider. No new credential is needed. The model endpoint hides the tab while disabled.
5. Verify TEST with synthetic image/video, a real provider request if authorised, and an isolated synthetic account. Check consent, decoding, frame citation, review, manual cycles, null/zero handling, export, agent grant/revocation, source removal, late-response isolation and live CSP. This does not validate industrial recognition accuracy.
6. Repeat the reviewed installation, schema, app CSP and activation in production. Read back deployed bytes/settings and verify the actual UI before claiming publication. Disable the vision flag to stop new use without deleting evidence or affecting the rest of the Planner.

## Validation

- `node --no-warnings --test server/test/planner-vision.test.js` and the full server suite.
- `node tools/verify-planner-vision.mjs --shots <private-directory>`: local server, real Chromium, synthetic image and browser-generated WebM, scripted provider, no real mail/payment/model calls. Playwright must be available to Node. `CHROMIUM_EXECUTABLE_PATH` can select an already installed compatible browser.
- `node tools/verify-planner.mjs`: existing Planner regression.
- App build, public-data guard, CSP contract/checker and reviewed Worker bundle builds.

Diagnostic submission atomically freezes the evidence for the selected tasks with the same case/request revision as the submitted answers. The approved release and generated PDF use that frozen evidence; later source edits/removal do not revise a submitted or issued scope.

Production activation, real provider visual accuracy, continuous object tracking/counting, calibrated measurements, automatic cycle segmentation, private cloud media storage and physical simulation are separate, unverified follow-ups until explicitly implemented and checked. Current working-plan and agent exports include saved evidence; an earlier issued diagnostic is not revised by adding a video.
