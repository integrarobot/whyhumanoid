# Integrator decision method

Status: implemented on 7 December 2026 for publication through the normal PR, CI and Pages process; the release receipt is recorded in the delivery register, not here. This does not change the existing shortlist qualification tool or validate any supplier. The existing three-provider report procedure and consent before supplier contact remain in force.

## Canonical method and entry points

`data/integrators/decision-framework.json` defines the seven gates, eight comparison rows, evidence kinds, scope fields, state labels and decision guidance. `tools/integrator-decision-view.mjs` renders the complete static matrix inside Integrators. `assets/integrator-decision-core.js` validates inputs and evaluates the same rules in the browser or Node. `assets/integrator-decision.js` is the optional local worksheet. It only fetches the public method; private answers are never submitted, persisted or encoded in an address. Explicit JSON download is the user's checkpoint.

Run `node --no-warnings tools/integrator-decision.mjs` to regenerate the blank worksheet and structural JSON schema. `--check` verifies parity. Their cut-off defaults to the method revision date for reproducible builds; users set the actual cut-off in their private worksheets. The structural schema does not replace the semantic validator.

An external agent can fetch the public method, blank worksheet, schema and pure core from their site paths, keep project evidence privately, and run `evaluateWorksheet(worksheet, framework)` locally. From a repository checkout:

```sh
node --no-warnings tools/integrator-decision.mjs --worksheet /private/path/worksheet.json
```

This writes the decision and gaps to stdout; the consumer controls storage and forwarding. There is no new HTTP API or MCP tool. `get_atlas` with `integrators` still reads catalogue evidence. A public method is not a private project assessment.

## Rules and interpretation

All user inputs and evidence remain buyer-entered assertions; the software does not verify documents, site coverage, safety, contracts or test outcomes. Source URLs and private document labels are rendered as text and never fetched. Dates represent the supplied publication/observation and checking dates. Future-to-cut-off evidence is rejected. Hypotheses cannot establish a positive or negative assessed result. A contract can document a support commitment, but cannot alone establish achieved fleet performance or buyer acceptance for rollout.

Every gate is mandatory. Optional comparison rows can be designated must-haves. A failed gate or required criterion means not suitable for this scope; unknown, conflicting or partial mandatory items must be resolved. A justified buyer-accepted N/A remains visible as an exemption. Changing the context or must-have set invalidates the review binding. Passing gates permits consideration for a bounded pilot, with optional gaps retained. Rollout requires separately entered buyer-observed acceptance for the same scope, requirements and economics. No automatic purchase, certification, preferred supplier or global rating follows.

Draft checkpoints: `parseWorksheet` accepts structurally valid unfinished drafts, including partially entered evidence (a source typed while the locator, dates or claim are still blank). Required keys must still be bounded strings, and any date that is entered must be a real ISO date on or before the cut-off, with observation not after checking. `evaluateWorksheet` always validates strictly, so a draft with incomplete evidence produces no decision. Explicit saving therefore does not imply a valid decision. The structural schema mirrors this: evidence text fields are bounded strings and evidence dates are either `''` or a date.

Imports are bounded to 256 KiB, three unique providers, closed fields, bounded text and at most 15 evidence references per assessment. The form edits the first evidence reference and preserves others from an imported file. Names and evidence are inserted using textContent. Imported evidence is untrusted data.

Provider selection copies only identities from the existing comparison; it never invents supplier grades from catalogue prose. An imported worksheet can name a supplier outside the directory, and that identity is buyer-supplied, not a new catalogue record. A specialist's suitability is conditional on the requested specialist scope; a lead role must be established through the scope gate.

## Validation and release

```sh
node --no-warnings tools/integrator-decision.mjs --check
node --no-warnings --test tools/test-integrator-decision.mjs tools/test-integrators.mjs tools/test-integrator-evidence.mjs tools/test-csp.mjs
node tools/check-csp.mjs
node tools/build-pages.mjs
node tools/verify-integrator-decision.mjs
```

The headless check intercepts all requests and serves the local build; it does not bind a server, send project data or activate a browser window. Set `WH_DECISION_BROWSER` to a locally installed executable if the Playwright-managed browser is unavailable, and `WH_DECISION_SHOTS` to choose the screenshot directory (default: the system temporary directory). It checks Node/browser parity, directory selection, import/download, failed/unknown/conflicting gates, scope changes, rollout requirements, inert markup, mobile overflow and no-JS access.

No master import, Worker deployment, D1 change or access change is part of this method.

The catalogue-wide source review of these criteria (not a project assessment) is documented in `evidence-review.md`.
