# Choose an integrator: supervised MVP review package

Version 0.1.0, 2026-12-14. Request: WH-20261214-INTEGRATOR-SELECTION. Javier subsequently authorised publication inside the existing Planner. [Release scope](release-2026-12-14.md) supersedes the original draft-only publication limit. Catalogue imports, external installations, permissions and schedules remain outside this release.

The public entry is Integrators, immediately beside the existing “Choose an integrator” decision method. It shares the directory comparison and published evidence. A buyer may continue in an existing/new native Planner case, review in Options and explicitly confirm a candidate-option draft. There is no second case system, model call, supplier contact or paid ranking.

The four adapted original blocks are:

1. [01 Requirements and proposed acceptance](01-requirements.md): scope, microtasks, resource inventory, simplest implementation, G0/G1 and owner dependencies.
2. [02 Development checklist](02-checklist.md): all 100 original/revision IDs, P/D/PR/V/NA states, evidence, responsibility and review date; no owner validation invented.
3. [03 Operating instructions](03-operation.md): trigger, context, knowledge/state, tools, review, persistence, failure, cost, stop and maintenance.
4. [04 Specific diagrams](04-diagrams.md): actual execution and G0–G5, in English with original Why Humanoid? identity.

[Procedure records A–E](records.md), [evaluation](evaluation.md), [freeze](technical-freeze.json), [technical results](technical-results.json) and [browser result](browser-results.json) complete the evidence trail. Original design sources remain unchanged outside the repository. Their content was read, not treated as an installed dependency. Inbox 0 was a method example only.

Status: published as a manual supervised prototype in **Planner → an accessible case → Options → Integrator selection**. [Publication receipt](publication-receipt.json) records CI, Pages, served-file readback and 25 browser checks against the live frontend with isolated fictional API calls. Real-account persistence and owner-accepted operational use remain separate checks. No real business savings or completed training is claimed. The Spanish palletising reference abstained against the 68-provider snapshot used for the initial review. Later catalogue updates are evaluated from the dated published evidence, without assuming the same result.

Reproduce with existing project dependencies:

```sh
node --no-warnings --test tools/test-integrator-selection.mjs server/test/planner-integrator-selection.test.js
node tools/verify-integrator-selection-reserved.mjs
node tools/verify-integrator-selection.mjs --out /tmp/wh-selection-browser
node tools/build-pages.mjs --check
node tools/build-app.mjs --check
node tools/build-site.mjs --check
node --test tools/test-csp.mjs
node tools/check-csp.mjs
node tools/check-public.mjs
```

The first-run reserved receipt is historical. Subsequent runs use the same cases only as regression. A future real acceptance set must be independently reserved and agreed by the owner before the pilot. CI adds these rule/browser regressions and keeps the existing native server suite.
