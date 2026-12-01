# Executable public evidence contract

The web `/evidence/`, HTTP `POST /v1/evidence/query` and MCP `query_evidence({request})` call the same deterministic engine. `GET /v1/evidence/contract` returns the current contract, catalogue row IDs and available public filter values. This is a structured research interface, not a general natural-language agent or an approval of robot capability.

Example HTTP body / MCP `request`:

```json
{"operation":"aggregate","metrics":["cases","records"],"dimensions":["country"],"filters":{"operational_status":"planned"}}
```

Operations and required parameters:

- `aggregate`: `metrics` (`cases`, `records`), optional `dimensions`, optional exact-match `filters` (string or list). Filters apply to evidence records before distinct counting. Empty ungrouped counts are zero; grouped results can overlap.
- `latest_evidence`: `deployment_id`, optional `published_on_or_before` (inclusive ISO day), optional `fields`. Dates order descending, `record_id` ascending breaks ties. Any partial/unknown matching source date prevents a day-precision latest assertion.
- `assess_version_transfer`: `evidence_robot_model`, `catalogue_id`, optional `filters`. Production catalogue IDs are stable API row IDs, not sheet positions or the numeric IDs in the frozen pilot. Existing source and target do not imply an approved transfer.
- `assess_delivery_autonomy`: `robot` (an unambiguous catalogue label), `country`, `delivery_before`, `without_remote_intervention: true`. Dated offers and task-specific autonomy require separate typed adapters; raw notes are observations only.
- `assess_task`: `robot`, positive finite `load_kg`, `bilateral: true`, `repeated: true`, nonempty `protocol`. Free-text payload maxima do not prove repeated performance under that protocol.
- `known_at`: `organization`, `known_on`. This public deployment projection has source publication dates, no deployment ingestion/knowledge-time ledger. This limitation does not describe the separate attribute verification ledger used elsewhere on the site.

Unknown operations, fields, metrics, requirements, ambiguous identities and impossible dates fail closed (`not_evaluated`). Missing proof is `insufficient_evidence`, never a negative capability verdict. Counts and responses are generated from the source projection; no model prose or candidate SQL is accepted. `trace` contains the normalized request, contract hash, public-data hash and source snapshot IDs. The hash identifies the public inputs used, not a cryptographic signature of their truth.

## Access and snapshots

One SQLite SELECT reads both datasets at the same database snapshot. Deployments use only `preview_data`; Humanoids use the free/public values. The engine additionally projects explicit field allowlists. Missing public projections, mixed snapshot IDs, duplicate identities or invalid dates make the snapshot unavailable (503) rather than silently dropping rows. There is no paging or truncation in the calculation. All users, including paid accounts, use this same public scope. Supplied invalid, expired or revoked credentials are rejected. API keys pass through the existing shared fair-use meter; responses are private/no-store and vary on Authorization.

No new data import, schema migration, subscription rule, model call or paid API usage is needed. The public operation contract has no SQL endpoint and no typed evidence adapters that would authorize capability claims.

## Verification

`server/test/evidence.test.js` runs the original twelve-question frozen experiment through the pure engine and actual HTTP/MCP transports. Gold answers are test fixtures only; runtime imports no fixtures. Additional cases cover duplicate records, renamed/ambiguous dates, identity failures, publication precision, ties, unsafe inputs and paid-field canaries. `tools/test-evidence-ui.mjs` runs all twelve forms and confirms they submit the right structured scopes and render server answers.

`node server/scripts/verify-evidence-live.mjs API_ORIGIN REPORT_PATH` independently computes the eight exact SQL answers from the existing public preview endpoint using Node SQLite, then checks the corresponding twelve operations against live HTTP and the official MCP client. It compares current complete public data, not the pilot's historical 8-case/23-record counts. No production fixture override exists.
