# Robot tasks and agent capabilities

One reviewed file, `data/capabilities/relations.json`, relates tasks, robots, agent interfaces, offers and cases by id. It does not copy the catalogue. The service reads it together with the published Commercial offers, Other Robots and Software data.

- Contract: `server/src/capabilities/contract.js`. Operations: `service.js`. Reader and HTTP: `public.js`. MCP tool: `mcp.js`.
- Access: public and read-only, through `GET /v1/capabilities`, MCP `robot_capabilities` and CLI `capabilities`. It never contacts a robot.
- Length: `find_capabilities` and `assess_task_feasibility` are brief by default (`brief.js`). `detail=full` returns every field. The other operations do not take `detail`. Unknown parameters are errors in HTTP and MCP.
- Maker-level check: `check_agent_compatibility` also takes the exact manufacturer of a scope without models, such as `interface=mhs&robot=Universal Robots`, or a phrase in `MAKER_PHRASES` (`service.js`). It answers `model_not_identified_by_source` and never transfers to a model.
- Pages: `/software/#capabilities` and `/agents/#capabilities`, from `tools/capabilities-view.mjs`. Edit the generator or the data, not the HTML.

## Evidence rules

- A claim cites one source or one catalogue record, with a date that source or record gives. Use the checking date only for an undated source.
- A stated fact cites a claim. Anything else is `not_established`, with an unknown and a next check that would close it.
- Keep actions and observations apart. Keep a demonstration, reported operation, a plan and an offer apart.
- Name a robot only as the source does. An interface documented for one robot is not evidence for another.
- Say in the claim when its support is a direct confirmation that readers cannot open.
- Feasibility, compatibility and total customer cost are never established by this service.

## Update

1. Edit the relation file. `reviewed` holds the value read at review time: an offer's version id, a case's reported date, the latest source check of a robot, or a profile's review date. A robot family has none.
2. A planned software profile uses `pending: true`. Set it to `false` once the profile is published.
3. The first review is the baseline and is always history. Add an entry to `updates` only with the verified UTC time at which the change was first live.
4. Run the check. A notice that a record changed means: read it again, correct the claims if needed, then update `reviewed`.

```sh
node --no-warnings tools/capabilities.mjs --check
node --no-warnings tools/build-pages.mjs
node --no-warnings --test tools/test-capabilities.mjs
cd server && node --no-warnings --test test/capabilities.test.js
```

## Release order

The Worker reads the relation file from the published site. Until the site serves it, the route and the tool answer `atlas_unavailable` (503). Until the Worker is deployed, the live links on the pages do not resolve. Verify both before announcing the feature.
