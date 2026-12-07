# WH-PD3: production verification, 7 December 2026

Implemented by Claude in PR [634](https://github.com/integrarobot/whyhumanoid/pull/634), independently reviewed and released by Codex. Accepted feature head: `641410d227273dcd1663d65bad0b61753c803000`; merged source: `5fd60c3cada89f9e8d9aeeef3449815bf23f652f`. The merged runtime and app trees exactly match the accepted candidate. Exact-head [CI 47775730449](https://github.com/integrarobot/whyhumanoid/actions/runs/47775730449) passed.

## Planner

Whole-task scope distinguishes robot work, retained human work and unknown responsibility. Published evidence is compared with one private task and one option/configuration. Saving a comparison does not create requirements or validate compatibility; questions and tests require explicit confirmation. Scope edits persist and stale the comparison.

Intervention breakdowns connect to existing economic scenarios, conditional sensitivities and thresholds. Applying support counts it once. Accepting a proposal creates one traceable draft and preserves the reviewed scenario. Derived support keeps its component basis rather than becoming an independent measurement. Installation time allocated to existing staff stays separate from incremental cash.

## Deployments

The initial subscriber-only cohort has 16 reviewed scope records across three existing cases. Every served field was compared with the independently reread native source. Supervision and recovery unknowns remain unknown; targets are not promoted to observed results. The actual Deployments link retains the deployment reference and lets the owner select a project, task and option. Public API/MCP access exposes no subscriber scope rows.

## Checks and release evidence

- 621/621 server tests, 44/44 PD3 browser checks, 11/11 independent route/MCP/arithmetic checks. Legacy-model compatibility, three UI regressions, generated-app parity and public/CSP guards passed. The earlier Planner regression passed 922/922 on `b808b8c`.
- TEST Worker `b095a800-fb31-482f-88c6-d49adeeababc`; production Worker `077a528e-a533-4f75-9800-e30744eb9426`. Bundles match; existing bindings, variables, secret binding names, runtime, static asset routing and headers were compared and preserved. Scheduled triggers were not changed.
- Normal production import workflow from reviewed main `1fcb0eaf5b9c01c62c60afe7c561eabc672add8f`: [dry run 47779634368](https://github.com/integrarobot/whyhumanoid/actions/runs/47779634368), then [apply 47779882132](https://github.com/integrarobot/whyhumanoid/actions/runs/47779882132), both HTTP 200. Only `deployment-scope`: 16 added, zero changed/removed; zero identity or search changes. Import receipt `imp_KKiF-GVJNrNpnimc`.
- [Pages 47778323972](https://github.com/integrarobot/whyhumanoid/actions/runs/47778323972) completed; published app JavaScript exactly matches the reviewed bytes. Later main changes at that point were unrelated delivery closeouts only.
- 23 real authenticated production checks passed using the owner's existing internal full-access account and a fictional private project. Covered scope, source parity, task/option comparison, explicit question confirmation, persistence, stale comparisons, independently calculated cost 2.40 EUR and intervention threshold, proposal preview and invalidation, new draft cost 2.70 EUR, retained reviewed scenario, private export, assumed basis, anonymous protection and widths 320/390/1440. No browser script errors, payments, report orders, model calls, grants or entitlement changes. The fictional project was archived and its ephemeral session revoked.
- The existing fictional-project MCP connection returns the released task scope and scenario intervention schema; the public catalogue connection returns `fields: none` for the subscriber scope table. No new access grant was created.

## Limits and TEST infrastructure

TEST is not reported as fully passed. Its [scope dry run 47778235760](https://github.com/integrarobot/whyhumanoid/actions/runs/47778235760) was rejected by Google federation before any workbook read or write. The existing Wrangler login has script deployment access but no D1 query permission; neither policy was expanded. Nine actual TEST checks passed through the comparison and explicit question flow, with the absent optional scope correctly labelled not documented. A QA wait incorrectly matched “Unsaved” as “saved” and reloaded before the debounced write; the corrected script waits for the exact POST 200 and success text. Subsequent TEST sign-in attempts reached its existing hourly cap and stopped. No full TEST success or staged-cohort parity is claimed.

Controlled production verification proceeded with the exact-head CI and local 621/44/11 checks plus those nine deployed TEST checks, a source-validated dry run before apply, preserved configuration and a known rollback version. The complete production journey then passed all 23 checks. Restoring TEST federation is a separate infrastructure issue. The initial cohort is limited to three cases, and these are software and data checks, not physical robot validation.
