# Planner, Reports and Research entrances

Authorised by Javier on 4 December 2026. A separate Services navigation below the brand exposes two existing commercial routes. The catalogue order is retained, with the public research category renamed Research.

- `/planner/`: annual subscription combining complete Deployments, the full Planner and authenticated agent access. Price and subscription rights come from the existing contracts; the workspace entrance remains `/app/#planner`, subscription checkout `/app/#subscribe`.
- `/reports/`: existing one-off company reports, their deliverables, samples, workflow and account entrance. Each request links to its existing service id; investment theses retain their own price and deadline. The report account remains `/app/#reports`.
- `/research/`: the existing public research atlas, with all findings and source checks. Its technical category id remains `reports`, without an access change. Individual publication URLs under `/reports/<slug>/` remain permanent. Known bookmarks to old index anchors forward to the corresponding Research anchor through a self-hosted script.
- `/deployment-planner/`: guide and fictional public demo, retained. `/subscribe/`: compatible chooser and old anchors, linking to the dedicated service pages.

The shared navigation lives in `tools/service-nav-view.mjs` and `tools/brand-view.mjs`. It is rendered in the homepage, generated pages, brand-domain app and bundled dashboard. Its external script measures the sticky header and marks the active workspace without account information or network calls. Page bodies are in `tools/services-view.mjs`, styles in `assets/services.css`. Change generators and rebuild pages, site and app. The Research display change also updates the public access-matrix descriptor; prices, entitlements, usage limits and request workflows stay unchanged.

Checks: `node --test tools/test-service-entrances.mjs`; `node tools/verify-service-entrances.mjs` (supports `--base`, `--out` and `PLAYWRIGHT_CHROMIUM_EXECUTABLE`); existing mobile, pages, app, research, CSP, public-data and server suites. The new browser journeys run in CI after the pinned headless Chromium installation. Public browsing makes no business write, email, model or payment request.

Publish through PR and exact-head CI. If deploying the updated Worker metadata and dashboard, snapshot the active runtime and all bindings and secrets, preserve every live feature flag and cron, validate TEST before production, and check the published app bytes and `/v1/access` descriptor. No database migration or workbook import is required. Record the final production verification separately after deployment.
