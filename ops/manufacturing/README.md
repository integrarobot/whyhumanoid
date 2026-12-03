# Manufacturing capacity and production

Requested by Javier on 3 December 2026. Public company profiles document manufacturing claims separately from robot specifications and deployment records. Expanded coverage is 37 manufacturers and 57 manufacturing claims, plus one sourced manufacturer identity. The December 3 expansion screens the other 176 catalogue manufacturers and adds 39 numeric claims for 27 manufacturers; screening without a publishable result is not proof of no capacity. It is selective, not a census or a ranking.

The editable source is the optional native tab `Manufacturing Evidence`. Its exact 22 headers and closed vocabularies are in `tools/manufacturing.mjs`. Each row is one claim, with a stable ID, exact company ID and path, manufacturer website, factory or network, models, metric, value, qualifier, original unit, period, facility status at the source date, event date, target period, evidence class, source URL, publisher, source date, locator, limitations and review date. Unknown quantities are blank in the sheet and null in the public snapshot, never zero. Dates preserve day, month or year precision; an undated source keeps an empty source/event date and renders an explicit unknown-date label. Never infer a publication date from an upload folder. Never infer a factory city from a headquarters address.

Refresh only this projection from a private export, then rebuild:

```sh
node tools/manufacturing.mjs --from /private/export.json --exported-at <ISO>
node tools/manufacturing.mjs --check --from /private/export.json
node tools/build-pages.mjs
node tools/build-site.mjs
node tools/build-app.mjs
node --test tools/test-manufacturing.mjs tools/test-news-companies.mjs tools/test-csp.mjs
node tools/check-csp.mjs
```

The snapshot is `data/companies/manufacturing.json`. An absent tab produces an empty snapshot, never a fabricated capacity. Invalid headers, duplicate claims, inconsistent identities, changed company routes, unsupported units, invalid URLs or dates and missing provenance stop publication. New manufacturer-only profiles require an explicit `identity` record, a new `mfg_` company ID and no name, host or path collision with an existing company. Existing company claims bind by exact ID and path, never name matching. PrimeBOT's identity release supports Q1/T1 attribution, not production volume.

Review every source in full before updating a claim. A review date does not make an older figure current. Preserve dated historical claims when useful; reconcile differing definitions before replacing them. Cycle time is design or demonstrated cadence as its source states, never automatically annualised. Network capacity, one line's design ceiling, cumulative production, annual production, shipments and commissioned robots are different scopes. No sum of factory capacities or market share is published. A manufacturer's statement, including one filed with the SEC, is not independent output verification. Third-party claims remain explicitly unsubstantiated and do not enter the directory's capacity summary.

The company directory links to all covered profiles and explains coverage. Maker profiles without reviewed figures say so without implying zero capacity. The company-only PrimeBOT profile does not create robot specification rows or deployment records. The initial release was a static public-web projection with no Worker, D1, access, API or MCP changes. The extension below adds HTTP/MCP access to this same source.

After CI and Pages succeed, verify every company's exact source links and original units, the PrimeBOT caveats and unknown quantities on desktop and mobile, with and without JavaScript. Retain the private source readback and production receipts outside Git. A sheet write or a green build alone is not a completed publication.

The schema also distinguishes `production_target`, `shipments_target`, `production_rate` and `cycle_time_target`. Capacities retain robots/year, robots/month or robots/day; a source with no denominator keeps robots and displays “period unspecified”. Approximate quantities retain `approximately`. `press_report` identifies press-only reporting without incorrectly attributing it to a manufacturer or implying independent verification. Targets are never promoted to achieved output just because their target date has passed. A prototype count, unfinished assembly, sales, orders, component units and full robot production must not be conflated. See `ops/manufacturing/2026-12-03-expansion.md` for review decisions.

## API and MCP extension (Javier, 3 December 2026)

`GET /v1/atlases/manufacturing` and MCP `get_atlas {"name":"manufacturing"}` return exactly the public snapshot used by the web. Discovery is in `/v1/atlases`, MCP `list_categories`, `tools/list` and the public agent manifests. CLI: `node agents/whyhumanoid.mjs atlas manufacturing`. The pure contract is shared with the web exporter; the runtime reader accepts only the fixed public file, validates all fields, rejects redirects/oversize/stalled or invalid sources and returns a bounded `atlas_unavailable` error. It does not import data into D1 or bake a second copy into the Worker. Future valid web-source updates flow through the same reader. See `/agents/#manufacturing` and `/agents.md` for metric definitions and source limits. The initial static-only release boundary above remains its historical scope.
