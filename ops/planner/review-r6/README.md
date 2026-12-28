# Planner inspection proposal: draft review only

This proposal is unmounted and disabled by default. It changes no existing OpenCV source, app route, deployment configuration, access scope or hosted database. Keep PR #1162 in draft. TEST and production activation require separate authorization.

## View, consent and recovery

`view` atomically captures the case revision and retained trace head with a new session-bound nonce. It returns `{view, revision, trace}`. Consent checks that the case is still that revision; draft consent also checks that the trace head is still the one viewed. Reopen the view after a case change or a new saved draft before authorizing another draft. Previously issued sibling draft consents become obsolete. An unrelated local export or original consent is not invalidated merely by a new trace.

The current browser session, owner, case, entitlement, current agent grant/key and per-action scope are checked on every operation. This laboratory still requires exactly one active connection and excludes archived or issued cases. Several grants remain denied pending a trusted connection-selection design.

For native OAuth, the connection is the existing server-issued `mcp_oauth_tokens.meter_id`, namespaced from an ordinary grant ID. Native refresh replaces a key/grant but keeps that connection identity. History, recovery, pending consent, renewal and pagination use the stable identity while checking the current live key/grant and scopes. A real disconnection, expired credential, scope reduction or a separate authorization cannot inherit or restore rights. Non-OAuth history stays bound to the specific grant. A browser session and its view are not OAuth access tokens.

History may be read by a new valid owner session with the same connection after opening its own view. Ticket use and receipt stay bound to the issuing browser session and nonce. Saved-draft recovery permits a later view in that same browser session; it does not become cross-session ticket use. A cursor must still refer to an authorized retained row in the same view. Restart pagination after expiry, cleanup, scope loss or a view change; it is a live list, not a snapshot.

## Originals, failures and observability

An original consent selects one completed PNG of at most 1 MiB. A duplicate digest remains an ambiguous new selection. Later operations use the media ID stored in the consent rather than selecting again by digest. A later duplicate cannot silently change that selection or prevent withdrawal of an otherwise valid unconsumed consent. Case revision and live media/scope guards still apply.

After a retained original consumption, a new authorization for that original must explicitly reference the previous operation's hashed `ref` as `renew`. The server validates and stores `renewed_from`. A reference is not a spending ticket. An independently authorized ticket is single-use; an original retry never returns bytes again. References can outlive their target within the retained window and are not permanent delivery evidence.

Consumption is the committed `lab_receipts` row. Dispatch initiation is a separate `lab_dispatch` row written only after native media read, complete-byte hash verification and response construction. Neither marker nor HTTP 200 proves client receipt or saving. History reports `receipt: unconfirmed`. Missing/corrupt bytes can leave consumption without dispatch; inspect receipt/history and obtain a fresh explicit authorization rather than automatically retrying a transfer.

Known denials and malformed input get an opaque 403. Storage/runtime faults get an opaque 503. `retryable` is true only for the read operations (`view`, `recent`, `receipt`, `recover`); a failed mutation/use must first be reconciled with existing status. Trusted `diagnose(event)` receives only fixed event, operation, phase and fault-kind enums. It never receives an error object, request, URL, body, session, account/case ID, token, digest or media bytes. The default writes that bounded event to the existing console. Logger failure cannot mask a 503. Disabled mode returns 404 before authentication, database or logging.

## Schema and lifecycle holds

`proposal.sql` stays outside migrations. It describes a fresh disposable experimental schema, including view snapshots, stable connection identity and renewal provenance. Reapplying it to that schema is idempotent; `CREATE TABLE IF NOT EXISTS` does **not** upgrade an older r6 laboratory schema. An old schema fails closed with a diagnostic 503. Do not silently drop, backfill or migrate existing data. Any hosted schema or lifecycle change needs its own review and permission.

The predeclared laboratory limits remain: 60-second consent, 2 KiB body, 120 retained consents per case, 20 results per history page and 24 hours of visible authorization history. Expired/hidden rows still occupy quota until trusted cleanup. There is no scheduler or public erase route. `clean` uses one fixed time cutoff for a child-first batch; erasure affects only the case's experimental rows/views, not native media, case data or reports.

Retention/quota policy, account/case erasure wiring, treatment of revoked connections and issued diagnostic cases, target capacity and real multi-isolate D1 behavior remain activation holds. A retained trace sequence and duplicate-report protection are local to retained records and can reset after cleanup. Use case, time and digest as context, not a trace number as a permanent identifier. Summaries and local JSON/JS digests remain user-reported synthetic claims, not server-verified detector outputs or industrial evidence.

## Validation

From `server`, using the existing dependencies:

```sh
node --no-warnings --test test/inspection-history.test.js test/inspection-endpoint.test.js test/planner-agent.test.js test/planner-oauth.test.js test/planner-intake.test.js test/planner-delivery.test.js test/planner-vision.test.js
```

The enabled endpoint suite uses the repository's real cookie authentication, native session/key/grant/OAuth routes, entitlement checks and media reader against its in-memory SQLite/D1 adapter. It covers revision/head changes, real OAuth refresh and stale-view revocation, narrower scopes, connection separation, owner/session/project isolation, malformed and oversized requests, cursor integrity, expiry/withdrawal, duplicate reports, simultaneous consumption, originals and explicit renewal, faults, quota and cleanup/rollback. This is local functional coverage, not a hosted D1, real-client or physical acceptance test. CI runs both inspection files through the existing `server` test glob. The private laboratory demo, selector, fixture host, customer files and private evidence are excluded.
