# Industrial Diversification Planner

A private planner for an industrial plant deciding which robot parts to test and quote. It lives in the subscriber app
beside the Deployment Planner (`/app/#industrial`) and is presented at `/planner/#industrial`. Contract 1, 21 December 2026.

## What it is

- One plan per plant: the plant, up to 30 part cards (evidence, competitors, buyers, unknowns, next test, team decision),
  economics, weighted priorities, a 90-day plan, issued versions, reports and progress.
- English by default, Spanish on request. The records do not depend on the language; a version keeps the one it was issued in.
- Two fictional plants, machining and plastics, open without an account (`#industrial/example-machining`,
  `#industrial/example-plastics`). Their figures are illustrative.
- Results are scenarios built from the figures entered. Unknown stays null, never zero, and blocks what needs it.

It is separate from the Industrial diversification report. That service keeps its terms (questionnaire, then invoice, bank
transfer, 7 days); nothing here requests, prices or orders it.

## Access

Same rule as the Deployment Planner (`entitlementOf`), no new price.

| | Signed-in account | Active Planner |
|---|---|---|
| Plant and part cards, import | yes | yes |
| Economics, priorities, investment ceiling, 90-day plan, tracking | no | yes |
| Versions, reports, CSV and JSON export | no | yes |
| Assistant | free parts only | whole plan |

Without an active Planner the paid values are not sent, and a save leaves the stored ones as they were.

Only the owner's browser session reaches a plan. Another account gets the same 404 as for a missing plan; an API key or
OAuth connection is refused. No MCP, operator view or public JSON.

## Storage

No migration. The plans use the tables of migration 0010:

- a plan is a `planner_cases` row, id `idp_…`, with the working project in `context_json`;
- an issued version is a `planner_items` row, id `idv_…`, inserted once and never updated or deleted by a route;
- revisions, write tokens and history are the ones the Deployment Planner uses.

`server/src/planner/service.js` excludes the prefix from every Deployment Planner list, count and read.

Limits: 50 plans per account, 700 KB per working plan, 1.8 MB per version, 6.5 MB of versions per plan.

## Code

- `assets/industrial-planner/`: record model, calculations, report, its fonts, examples, dictionary, workspace and styles. The browser
  and the Worker run the same model, calculations and report. The base formula is `assets/economics-core.js`.
- `server/src/planner/industrial/`: `plans.js` (storage and access), `routes.js` (`/v1/industrial-planner/…`),
  `assistant.js` (context, instructions and answer checks).
- `server/public/premium.js`: the `#industrial` route. The files load the first time the section opens.
- `tools/services-view.mjs`: the section on `/planner/`.

After editing a file of `assets/industrial-planner/` or `economics-core.js`: run the core tests, copy the hash they ask for
into `IDP_V` in `server/public/premium.js`, then `node tools/build-app.mjs`.

## Report

`report.js` writes the report for the app, the API and the downloaded file. Dark A4 pages with the house logo, colours and
type: cover, decision, plant, comparison (with postponed and discarded parts), one chapter per part, market by country,
economic scenario, pilot, 90-day plan, inputs, sources and method.

- Evidence and economics stay apart. The decision page shows no amounts; a blocker that comes from the calculation is
  introduced as such. The economic chapter opens with how many inputs are measured or quoted.
- A company marked as possible is a contact to propose, never a customer. Companies are grouped by their recorded country.
- Sources are numbered in order of first use and each number links to its page (https only).
- Optional fields, added on 21 December 2026 within contract 1: `report` (summary, strategy, market, economics, pilot; paid
  part, edited in the Report tab), `analysis` on a card and `country` on a buyer. Files and versions without them stay valid
  and keep their digest. A Worker older than this change refuses a file that has them, so the Worker is deployed first.
- Sensitivity (one input at a time, and price, volume and cycle together) is calculated with the evaluation and stored in the
  version. An earlier version says it has none; it is never recalculated. Its stored content is unchanged, shown in the
  current layout.
- `fonts.js` holds the brand fonts for the downloaded file, which makes no network request. The app page uses its own.
- PDF: print from Chrome or Edge with background graphics on. Other browsers may leave white margins and no page numbers.

To review a report outside the app: `documentHtml({ project, evaluation, version: null, today })` with `calc.js` and
`report.js` in Node, then print the HTML from Chrome.

## Assistant

It runs through the Deployment Planner's exchange (`runExchange`): same provider, flags, per-request consent, read-only
catalogue tools, daily limits shared by the account, and `store: false`. It proposes text for blank fields, never figures,
and the owner decides whether to use it. It never writes to a plan. The people named as owners, the tracking notes and the versions are not sent.

## Tests

```
node --no-warnings --test tools/test-industrial-planner.mjs            # core, both languages
cd server && node --no-warnings --test test/industrial-planner.test.js # API, access, versions, assistant (in npm test)
node --no-warnings tools/verify-industrial-planner.mjs                 # real browser, local API, fictional data
```

All three run in CI.

## Release

1. PR to `main`, CI green.
2. Deploy the Worker of that commit to TEST, then to production. No schema operation and no new secret. The assistant uses
   the existing `PLANNER_ASSISTANT_*` settings.
3. Merge, so Pages publishes the app, the assets and `/planner/`. The Worker goes first: an app without its routes shows an
   error on opening the section.
4. Check production with an internal account and a disposable plan: both examples signed out, create, save, reload, issue a
   version, report, export, import, one assistant question, then archive the plan. Check a free account too, and that the
   Deployment Planner list has not changed.

## Rollback

Revert the web first; the section disappears and stored plans stay in D1. Avoid returning the Worker to a version
older than this one once plans exist: it does not know the `idp_` prefix and would list an owner's plans among that
same owner's Deployment Planner cases. If the Worker must go back, keep the prefix exclusion in `service.js`.
