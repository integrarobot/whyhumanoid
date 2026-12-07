# Tesla robotics company research map

The stable company route is `/companies/tesla/`. The version-specific robot route remains `/humanoids/tesla-optimus-gen-2-86/`; the programme history belongs to that route and retains its separate reviewed source and generation labels.

The company research source is `data/companies/tesla-robotics.json`. It is a separately reviewed editorial map, not an export of robot specifications or a replacement for the canonical catalogue. `tools/tesla-robotics-view.mjs` validates citations, dates, source URLs, reading references and private-link exclusions before rendering it. The public JSON is downloadable from the page. It does not create an API/MCP tool or change the backend catalogue.

For an update, read the source documents and assign each claim its scope: concept, named generation, subsystem, demonstration, reported production, future plan or editorial inference. Keep Fremont and Texas separate. Degrees of freedom are not actuator counts. Group-wide training infrastructure is not dedicated Optimus compute; vehicle chips do not establish later robot configurations. An editorial article about component reuse does not establish a verified supply relationship.

The reading register contains explicit Optimus/Tesla Bot mentions in the reviewed published archive. Its scope is stated to the reader; it is not guaranteed to cover every edition. Selected analysis milestones link to entries already in that register. Historical headlines retain their date and are not rewritten as current facts.

Rebuild with `node tools/build-pages.mjs` and check `node tools/build-app.mjs --check`. Run `node --test tools/test-tesla-robotics.mjs tools/test-nvidia-robotics.mjs tools/test-company-search.mjs tools/test-csp.mjs`, public-data and CSP guards, and responsive browser checks. The research presentation reuses the established NVIDIA research stylesheet. No new executable inline code or remote embedding is required.

Publish through a scoped PR, passing CI and Pages, then verify the public company page, structured JSON, source anchors, no-JavaScript reading and links to the existing robot history. Preserve listing research, manufacturing evidence, company news and deployment summaries below the research map.
