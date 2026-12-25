# Where Atlas reaches a reader

Atlas here means Deployments and everything built from it. Taken from the code and from the published tree at `4b6b57b2`:

```
node --no-warnings ops/publication/surfaces.mjs 4b6b57b28ced264d8baa3f427ac2cb50b4fda596
```

The command lists the published files and fails if a route, an MCP tool, a CLI command or a file compiled into the Worker has not been classified. It checks that each is classified, not that the class is right: that was read in the code.

## Main finding: three sources, not two

| Source | Changes when | Surfaces |
|---|---|---|
| D1 | An import commits | Rows, relations, search, evidence queries, case scope, task plan |
| Site | The site is published | Pages, downloads, and the API and MCP atlases the Worker reads from the site on each request |
| **The Worker itself** | The Worker is deployed | `commercial-evidence` and `deployment-data-pilot` atlases, verification notes beside rows, company, dataset and report search, links in search results |

The coordinator covers the three. A turn names the identity of the code and data compiled into the Worker (`server/scripts/release-id.mjs`), deploys it when it changes and does not confirm the site while production reports another (`GET /v1/release`). `tools/permalinks.json` counts only for the part the Worker reads, so a new news address does not ask for a deployment. Moving those files to the site, where the other atlases are, would still save deployments.

## Web: 1,192 published files

| Area | Files | How it depends on Atlas |
|---|---|---|
| `deployments/` | 417 | Index, case pages, buyers, humanoids, safety |
| `companies/` | 415 | Links to cases, counts and dossiers |
| `other-robots/` | 227 | Links to cases |
| `robots/`, `humanoids/` | 46 and 45 | Links to cases |
| `data/` | 10 | Case ids, links and derived atlases |
| `assets/` | 6 | Case graphics and downloads |
| `news/`, `es/`, `robot-deployment-report/` | 4, 3, 3 | Links to cases |
| `answers/`, `simulators/`, `agents/` | 2 each | Links, or instructions to read the data |
| Home, `benchmarks/`, `integrators/`, `investment/`, `offers/` | 1 each | Links to cases |
| `app/`, `llms.txt`, `agents.md`, `.well-known/`, `sitemap.xml` | 1 each | Read the API or list addresses |

These are files that name a case, link its page or read its data. Counts printed as plain text without a link are not detected, for example in `method/`, `regulations/` or `reports/`. A real Atlas publication, [integrarobot/whyhumanoid#1116](https://github.com/integrarobot/whyhumanoid/pull/1116), also changed those. This is why the site is published as one whole package and not by folders.

## API, MCP and command line

| Source | API | MCP | CLI |
|---|---|---|---|
| D1 | `/v1/datasets/<id>` and `/preview` for deployments, entities, evidence-links, deployment-updates and deployment-scope; `/v1/relations` and `/preview`; `/v1/deployments/<id>/scope`; `/v1/evidence/query`; `/v1/agent/task-plan` | `get_rows`, `get_relations`, `query_evidence` | `rows` |
| D1 and Worker | `/v1/search` | `search_catalogue` | `search` |
| Site, read by the Worker | atlases `deployment-programs`, `deployment-robot-types`, `other-robots`, `commercial-offers`, `manufacturing`; `/v1/offers*`; `/v1/capabilities` | `get_atlas`, offer tools, `robot_capabilities` | `atlas`, offer commands, `capabilities` |
| Worker | atlases `commercial-evidence`, `deployment-data-pilot`; `/v1/verification`; `/v1/evidence/contract`; `/v1/datasets`; `/v1/atlases`; `/v1/access` | `get_atlas` for those two, `list_categories` | `atlas`, `categories` |
| Private records that quote Atlas | Planner, Industrial Planner, watchlists | Planner and watchlist tools | `watchlists` |

## Downloads

`data/robot-deployments.json`, `data/preview/{deployments,entities,evidence-links}.json`, `data/deployments/*.json`, `data/public/projection.json`, `data/answers/answers.json`, `data/evolution/charts.json`, `data/other-robots/atlas.json`, `data/humanoids-catalogue.{json,csv}`, `assets/deployment-graphics/*`, `assets/moxi-chla/moxi.csv` and the published report PDFs. A PDF or an image does not say which reading it came from: listed, not verified automatically.

## What does not go back

- **Private evidence.** Saved Planner comparisons and trial drafts keep the evidence as it was. A rollback must not rewrite them.
- **Reviewed milestones.** `deployment-updates` refuses to remove or edit an accepted milestone. Once a publication adds one, the earlier reading cannot be imported again and that turn stays frozen. The way out is forward: a superseding milestone and a new publication. The coordinator accepts that as a `data` turn that names the frozen one, not as a rollback.
- **Copies outside.** Browser caches of up to 5 minutes on public API answers, search engines, agents and anyone who downloaded a file.

## Checking a publication

| Surface | Proof before the turn is released | State |
|---|---|---|
| D1 rows, search documents, relations and dossiers | Read back from production and compared with the last reconciled import and the reserved snapshot | Done in this branch, synthetic |
| Site | Identity of the active package read from the pointer, never from the public edge, which adds text | Done in this branch, synthetic |
| API and MCP over D1 and site | One real answer per row of the table above, compared with the same case id | To do in TEST |
| Worker data | The identity the deployed Worker reports, before promoting and before releasing the turn | Done in this branch, synthetic |
| Cross references | Every `/deployments/<slug>/` link resolves inside the package; ids of D1 and site match | To do in the parallel simulation |

During the turn D1 changes before the site, so for a while the API and the pages can disagree. The design makes that visible and recoverable; it does not remove it.
