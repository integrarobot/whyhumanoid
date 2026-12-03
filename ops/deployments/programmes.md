# Reviewed deployment programmes

The optional native `Deployment Programs` tab groups public deployment cases into reviewed customer programmes. It has ten exact headers, in `server/src/deployments/programs.js`. Case membership, context, robot family, phase markers, scope, review date and media metadata are explicitly reviewed. Every marker references public evidence of a member case. No full case row, claim text, private source id, task description, integration, numeric performance or contract terms enters the snapshot.

The matrix is a selected cohort, not a census or a market conversion estimate. Marker dates come from their source records. Stage columns are categorical, not an elapsed-time axis. Regular use needs its own explicit reviewed marker. Expansion announced, expansion reported, a new task and renewal are distinct markers; a renewal is never inferred. Ended/paused/replaced/cancelled markers apply to referenced cases, not automatically to every case in a programme. A later source for another task does not verify earlier continuity. Missing updates do not establish inactivity.

Robot families distinguish humanoids, arms, manipulators and machinery. Manufacturer-owned operation, related corporate groups, development partners and external customers retain different context labels. Meituan is a collaboration/platform partner; Nepstar is the identified pharmacy operator. The precise commercial chain is not inferred.

Publication:

1. Write/re-read the reviewed native evidence, optional programme tab and historical updates. Preserve prior evidence and immutable reviewed milestones. Run scoped Deployments import first, then deployment-updates, each in dry run before writing.
2. Export Deployments public fields from the same private workbook export; add the successful import receipts/review state and export the history with the existing exporter.
3. `node tools/deployment-programs.mjs --from <private export> --exported-at <ISO>` writes only `data/deployments/programs.json`. `--check --from <private export>` reconciles it with the native source; the public guard resolves every member and marker against published public evidence.
4. Rebuild public projection, evolution/release, pages, site, app and discovery. Test public boundaries, HTTP/MCP parity, filters, direct links and mobile widths. Source dates, last review and optional visual recording conditions remain separate. Media with unknown speed, cuts, supervision or interval keeps those fields explicitly unknown.

Web, HTTP `GET /v1/atlases/deployment-programs`, MCP `get_atlas` with `name=deployment-programs`, and CLI `atlas deployment-programs` consume the same fixed public snapshot. HTTP and MCP optionally filter `program`, `family`, `phase`; unknown parameters fail. Public evidence IDs resolve through Deployments `get_rows` to dates, source links and attribution. Full case details and histories retain the existing subscriber access checks. The public loader is bounded, accepts only the fixed first-party JSON path, and rejects redirects, malformed/private fields, oversized or stalled responses. No D1 schema or new access entitlement is required.
