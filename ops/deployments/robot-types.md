# Deployments by robot type

Assignment WH-DEPLOYMENTS-OTHER-ROBOTS-20261216-01 (Javier, 16 December 2026). Status: functional publication verified in production on 16 December 2026 (PR 907, Worker TEST and production, checked by Codex); the visual correction of the case cards is published and verified (PR 919, merge a23ea179, Pages 49827831372; Codex's public check, closeout WH-20261216-1611-deployments-robot-cards). Classification of ZIZAI by source needs its own treatment; the catalogue is unchanged. The inferred readings of `tools/deployment-robot-classes.json` remain proposed.

## What it is

Three entries in Deployments: `/deployments/humanoids/`, `/deployments/other-robots/` and `/deployments/all-robots/`, with filters by task, family, sector, country and status, and counts without duplicates. Free, static and readable without JavaScript (the filters are an enhancement).

## Sources and scope

`data/deployments/robot-scope.json` is generated only with `node --no-warnings tools/export-robot-scope.mjs`, from snapshots that are already published:

- public Deployments cases (`data/preview/deployments.json`, fields from `fields.js` only);
- Other Robots atlas cases (`data/other-robots/atlas.json`), with their model and family;
- reviewed programmes (`data/deployments/programs.json`), for the programme family;
- the reviewed reading `tools/deployment-robot-classes.json` (state `proposed`) for what no relation establishes.

Each collection states its provenance and scope in `sources`. The historical Deployments aggregates (evolution charts, home counts) cover Deployments cases only, not the atlas cases, and the page says so.

## Rules

- A family-level relation in the graph (version not stated) supports the humanoid class (`catalogue_family`) but never links a generation's page; only a model-level relation links a robot (GXO/SPANX names Digit, not Digit 5).
- Robot type precedence: catalogue relation, programme family, Other Robots case and, last, the reviewed reading. The first three are labelled "documented"; the reading, "reading". With none, "not established", never inferred from prose.
- Classification by case, by model and by family are independent. A programme groups cases; it is not a site.
- An atlas case with `existing_deployment_url` is the same case: it is counted once.
- A case's tasks do not change the model's tasks: on the model page they appear apart ("in a case"). A pilot is not general commercial availability.
- No paid Deployments field is copied or served.

## API, MCP and CLI

`GET /v1/atlases/deployment-robot-types` (filters `scope`, `task`, `family`, `sector`, `country`, `status`; an unknown parameter returns 400), MCP `get_atlas` with `name=deployment-robot-types` and CLI `atlas deployment-robot-types`. Same access, quotas and prices.

## Reports and Planner

Implemented: the Planner assistant tool `find_other_robots` (also used by the diagnostic automation) returns each case with the models it names (`models_named`), its status, control mode and conditions as reported, and each model with its documented cases (`documented_cases`). A model found only through a case carries `match: named_in_documented_case` and keeps its own tasks, capabilities and availability. Tests: `server/test/planner-other-robots.test.js`.

Not implemented: reports do not read `data/deployments/robot-scope.json` yet. The public page only explains how to read the evidence and does not advertise report features.

## Tests

`node --no-warnings tools/export-robot-scope.mjs --check`, `node --no-warnings --test tools/test-robot-scope.mjs` (in CI), `server/test/deployment-robot-types.test.js` and `server/test/planner-other-robots.test.js`. `robotScopeProblems` validates the keys and types of every nested structure. Possible duplicates review: `--review`.

## New data

The Spot + Veho case enters through plan `WP-20261216-veho-spot-delivery-01` (Other Robot Cases, row 30). After Codex's write receipt, the atlas export must change that case only; held internal rows are not published.
