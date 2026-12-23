# Current process baseline: local preview

WH-20261223-DIMENSO, Planner portion only. A reversible prototype inside the existing **Operation evidence** entry, not a Dimenso integration, customer trial, new data type or production release.

It prepares two plain-text source notes from an authorised reference, steps, a normal run, an exception, human help, the task owner's accepted-result criterion, a future pilot question and unmeasured values. Declared, observed and unknown bases remain separate. An observed basis requires a locator; the fictional blue-block example cannot be relabelled observed. Empty values stay unknown, never numeric metrics. An acceptance criterion is not an accepted robot result, training data or a safety assessment.

The helper requires deliberate application and confirmation before replacing nonempty unsaved notes. It refuses to modify a saved source. It never saves, uploads or calls a model; source registration, review, export and existing access checks remain the usual steps. Navigating away discards an unsaved draft. A registered source retains its notes through the existing private evidence flow.

## Run and inspect

Use the existing project dependencies and a local Playwright Chromium installation:

```sh
node tools/verify-current-process-preview.mjs --serve --shots /private/tmp/whyhumanoid-current-process-preview
```

The command exercises the actual app, local HTTP handlers and SQLite fixtures, and prints a localhost link. The preview start page provides a fictional local sign-in and the Operation evidence entry. Mail is a local test outbox. The server binds to loopback only. Stop its process to close the preview.

Only this harness injects `<meta name="wh-preview" content="current-process">`; the runtime also checks a loopback hostname. The production HTML and normal app entry have no flag or new UI. No production service, D1, account or credential is touched. No dependency, schema, API or access-matrix change. New builder tests live in the existing server test suite.

## Checked locally

37 relevant tests pass (the 16 new builder checks plus existing provider and operation-evidence tests). The focused browser verifier passes 23 checks on the actual Planner entry, including 1440/390/320 px, authorisation, no automatic save/model request, source registration/export, saved-source protection and the existing free-account gate. These are fictional local checks, not physical robot or production validation. Public PR review and full CI remain separate gates. Do not merge or publish the Planner prototype as part of the source-only provider plan.
