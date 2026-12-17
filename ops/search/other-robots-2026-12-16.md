# Published Other Robots in catalogue search

Request: `WH-20261216-STRETCH-MCP-SEARCH`. Prepared by Codex on 16 December 2026. Production activation is pending review.

## Reproduced cause

The public MCP `search_catalogue` with category `other-robots` returned the legacy Hello Robot directory row for `Stretch`, and no result for `Boston Dynamics Stretch`. In the same public service, `get_atlas` already returned `OR-M-BD-STRETCH`, `OR-M-HELLO-STRETCH-3`, `OR-M-HELLO-STRETCH-4` and their reviewed cases. The public cases page links DHL and Hermes unloading to the Boston Dynamics model.

`server/src/search/index.js` queried `search_docs`, populated from legacy dataset rows, with separate public supplements for Companies and Research. The structured Other Robots atlas was not one of those supplements. This is a discovery gap, not a missing catalogue record.

## Correction

- HTTP search, MCP search and the Planner global-search tool pass the existing fixed public-resource reader into the shared search function. Only unfiltered or Other Robots searches fetch this atlas; a query constrained to another category neither waits for it nor reports it as an unavailable source. Its established Other Robots loader validates the full snapshot, references, public boundary, hash, size and deadline.
- Existing model and case IDs become read-time search documents before category/tag filtering, ranking, facets, counts and pagination. No D1 index write or import is needed. The response identifies the snapshot used.
- Model documents keep their own fields. Cases receive model identity only through their reviewed `model_ids`; family-only cases remain without an exact model. A specific manufacturer/model/version query constrains those identities, so a mention of another generation in a limitation cannot transfer its cases.
- Results distinguish `model` and `case`, retain the recorded version (including null), and preserve case task and status. Links use the existing canonical page or permalink registry. Matching canonical models replace their covered legacy search listing; a query found only in a legacy field keeps that result. The original legacy records and IDs remain available through `get_rows`.
- A missing or invalid atlas leaves an explicitly incomplete search. HTTP/MCP and the Planner search consumer preserve that disclosure. Incomplete HTTP responses use `no-store`; the app shows the warning and does not memoize the partial result as a complete search.

No catalogue snapshot, evidence, case phase, identifier, access rule, migration or import operation changes. No newsletter change.

## Sites and exact versions (WH-AGENTS-20261217)

- A case's published `site` is now searchable: Haldensleben, Falset, Milwaukie and Sengkang General Hospital each find their case.
- A query that states a generation (`Stretch Gen 2`) or a numbered model of an atlas family (`Stretch 2`) is matched as one identity (`server/src/search/identity.js`). A result must name that version, or hold the exact phrase as text; separate words no longer match another robot's `Gen 2`. A model number is never read as a generation.
- When every source was read and no record names the version, the response carries `identity_gap` with the requested version and the recorded models of that name, not as equivalents. HTTP, MCP, the Planner search tool and the app state it. An unavailable atlas or an unrelated category never claims a gap.

## Separate consumer checks

The app's global search calls `/v1/search`; its DOM verification checks the category parameter, canonical model link and incomplete-result recovery. This is a local DOM check, not a production browser acceptance.

Planner's `find_other_robots` model finder is a different path: it already reads the validated public atlas instead of `search_docs`. It found the Boston Dynamics model before this fix. Its path is tested separately; this change does not replace it or claim that all Planner selectors shared the original defect.

PR [907](https://github.com/integrarobot/whyhumanoid/pull/907), head `ad72e4ebf181bec53be1b33581c6feed4fe875be`, extends robot-type views and Planner case/model evidence. The search patch applied cleanly in a separate checkout of that exact head. Its robot-type/MCP/Planner tests and this regression file passed together (19 tests). This change does not edit its atlas, robot-scope index, view/export tools or import plan. The earlier head `2dba8ae70bf276186d28cb7ecd746d11db4fa4b4` also passed the combined checks; recheck any further changes before merging.

## Validation and release boundary

- Before the fix: the new HTTP/MCP regressions failed to find the Boston Dynamics model and unloading cases; the separate Planner model-finder check passed.
- Search/access/geography/MCP/Other Robots checks: 33 passed; the regression and Planner assistant checks passed together (24 tests, overlapping with the first command).
- Existing app DOM verification passed, including canonical Other Robots links and unavailable-source retry. `build-app --check` passes; the generated app HTML changes only its script content hash.
- A broader local server run passed 725 tests and failed 19 because its sparse checkout omitted unrelated static fixtures/configuration. It is not recorded as a green full suite. Repository CI must run from its complete checkout.
- The tests exercise HTTP and an official MCP SDK client, prove public/subscriber parity, preserve legacy access and compare the D1 search index before and after the queries without rebuilding it.

Release requires the usual PR/CI review and activation of the Worker plus the generated app. Production search has only been checked to reproduce the issue; the fix has not been activated there. Do not execute a second catalogue import for this correction or for PR 907.
