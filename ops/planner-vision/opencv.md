# OpenCV recognition in Operation evidence

Updated: 2026-12-14. Implementation requested by Javier. Publication is established by the release receipts, not by this document.

## User experience and attribution

Operation evidence has **Recognise a visual reference with OpenCV**, alongside the existing, separately attributed OpenAI contextual interpretation. The user captures up to four frames from the matching local original, chooses a reference frame, marks a distinctive rectangle by dragging or entering pixel coordinates, names it and sets a similarity threshold. OpenCV finds the single closest visual pattern in each selected frame. In the reference image it excludes the marked region and overlapping positions, so a photo searches for another occurrence rather than reporting its own reference as recognition. If no independent search area remains, it abstains without inventing a score or savable result.

The interface names **OpenCV.js 4.13.0**, explains local processing and displays the actual runtime version in results. The reference label is entered by the user, not an inferred semantic object class. Similarity is normalized grayscale correlation, not probability or accuracy. A negative result is shown normally. Changing scale, viewpoint, lighting or occlusion may prevent a match. One best candidate is not an object count, cycle duration, calibrated dimension, robot feasibility result or industrial validation.

The existing OpenAI flow still requires its explicit sharing consent. OpenCV matching does not call it, upload images or consume a model quota. Existing AI/manual records retain their original attribution. New matching results are proposed observations and require an explicit save and review; no automatic plan changes occur.

The private evidence endpoint advertises `local_recognition` only when the server supports OpenCV provenance. The client enables the matching controls only for its supported technology/version. An older backend therefore keeps them unavailable during a staggered frontend/backend rollout, rather than exposing saves that it cannot accept.

## Runtime and source

- UI: `assets/planner-opencv.js`, loaded in the evidence section.
- Short-lived worker: `assets/planner-opencv-worker.js`, started only by the explicit matching action and terminated on completion, failure, timeout, navigation or source/frame changes.
- Runtime: self-hosted `assets/vendor/opencv/4.13.0/opencv.js`; official source, exact hashes, license and modifications in the adjacent manifest and notices. No runtime third-party CDN, new key or paid service.
- `tools/vendor-opencv.mjs --from <reviewed upstream file>` reproduces four closure-based Embind glue substitutions; the embedded OpenCV WebAssembly remains byte-identical. These replace JavaScript code-generation wrappers without changing OpenCV's image algorithms. `--check` verifies runtime and WASM hashes and absence of dynamic Function constructors.
- Real OpenCV operations include `matFromImageData`, `cvtColor`, `roi`, `meanStdDev`, `matchTemplate` with `TM_CCOEFF_NORMED`, and `minMaxLoc`. Reference-overlap exclusion edits the score map, not the source pixels. All Mats are released and the worker is terminated.
- Inputs are bounded to four images, each at most 512 by 512 pixels; rectangles must be in bounds and at least 8 by 8 pixels. Low-texture references abstain. A 30-second parent timeout also covers loading/compilation failures.

The app's generated meta CSP permits `wasm-unsafe-eval` and only same-origin workers; it permits no JavaScript `unsafe-eval`. The existing live app/asset header policy already permits WebAssembly. Do not broaden another page's header policy. Check deployed response headers and a real worker separately from the local policy file.

## Private evidence and compatibility

The additive `computer_vision` observation basis uses the existing `planner_vision_records` table, access checks, atomic case revision, export and frozen diagnostic scope. No migration or master import is needed. The server validates technology/version/algorithm, the current source hash, source task, sampled coordinates and timestamps, threshold/score consistency and reference exclusion. Review may change only status and note. A matching result cannot be relabelled as a manual accepted cycle. Saved observations, assistant context and report output identify OpenCV separately from OpenAI and manual observation.

`recognition` retains the runtime version, algorithm, local-processing basis, source hash, user reference label/rectangle/frame/time, target sampled frame dimensions/time, threshold, correlation and candidate box. Coordinates are sampled-image pixels, not calibrated physical dimensions. Results are browser-computed evidence submitted by the team; structural validation does not independently reproduce recognition on the server. Original image/frame bytes are not retained in the evidence records.

## Checks and release

Run the vision server tests and vendor test, `node tools/vendor-opencv.mjs --check`, the app build/check, public/CSP checks, the existing Planner regression and the full server suite. `node tools/verify-planner-vision.mjs` now includes the actual runtime through `tools/planner-opencv-checks.mjs`: known translated reference, repeated reference within one photo, negative result, constant/out-of-bounds inputs, no uploads/model calls, save/review/reload/export, mobile widths, runtime failure and cancelled late results.

Publish through one branch/PR, green exact-head CI, TEST, merge/Pages, production and public asset/runtime readback. Preserve current Worker runtime, bindings, secrets and static asset settings; historical deployment examples do not establish current configuration. Use synthetic media for software verification. No generic object detector, industrial accuracy claim or training-data claim is introduced.

Primary documentation: [OpenCV template matching](https://docs.opencv.org/4.13.0/d8/dd1/tutorial_js_template_matching.html), [OpenCV.js usage](https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html).
