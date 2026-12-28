# Planner inspection: proposed retention and cleanup policy

Status: **PROPOSED, NOT APPROVED OR ACTIVE**. Prepared 2026-12-28 for [draft PR #1162](https://github.com/integrarobot/whyhumanoid/pull/1162). Runtime baseline: `c4dfcaf3b606e6b5692e2ca893e248d18dc8115c`.

Preparing this policy does not authorize implementation, a hosted migration, a scheduler, TEST, production, merge or a new cost. The endpoint remains unmounted and disabled. This policy concerns the experimental inspection tables, not the existing Planner's customer retention terms, original media, issued reports or published OpenCV behavior and attribution.

## 1. Decisions proposed for approval

All decisions below are pending Javier's approval. Timings are proposed operational targets, not verified service promises.

| ID | Proposed decision | Current implementation / work still needed |
| --- | --- | --- |
| RP-01 | A consent is usable for 60 seconds. Inspection history is available for at most 24 hours from consent creation, subject to current access. Reads and OAuth refresh never extend either deadline. | Existing guards implement these windows. |
| RP-02 | Delete expired experimental rows from the active database within 15 minutes after the 24-hour boundary. Run trusted cleanup every 5 minutes. | `clean()` exists; discovery, scheduling, health, retries and lifecycle hooks are not connected. |
| RP-03 | Retain at most 120 consents and 20 inspection views per case. Begin with an explicit pilot allowlist of at most 10 accounts / 20 cases. Reject new admission at a cap; do not silently evict retained evidence or raise native quotas. | The 120-consent cap exists. The view and pilot caps require implementation. |
| RP-04 | Logout removes that browser's view within 15 minutes; real connection disconnection removes that connection's inspection rows within 15 minutes. Account/case erasure, archive or report issuance removes the affected experimental case data within 15 minutes. Access denial takes effect independently of cleanup. | Native access denial exists. Event capture, connection-specific erasure and verified orchestration are missing. |
| RP-05 | Routine expiry and selective erasure must preserve the cleanup transaction's invalidation of all case views whenever any retained receipt is removed. Users reopen the view and explicitly authorize again. | Case cleanup already does this. A future connection-specific purger must preserve it. |
| RP-06 | Permit only one unconsumed, unwithdrawn, unexpired original authorization per owner/case/connection/file/digest. Renewal with a valid retained predecessor selects its stored file ID, even after a later duplicate upload, with all current access and media guards reapplied. | Changes the documented N5 laboratory behavior. Requires guarded writes, tests and review before any hosted run. New selection by an ambiguous digest remains denied. |
| RP-07 | Keep case-wide report deduplication while the receipt is retained, connection-private history and deliberate retry after a preconsumption refresh race. Provide a safe owner-facing reason for retained-report conflict without revealing another connection's details. | Deduplication and isolation exist. The explanatory response/UI requires review. No automatic transfer retry is allowed. |
| RP-08 | Use only bounded diagnostic enums; retain approved operational logs for at most 7 days, raw private validation artifacts for at most 24 hours and private redacted validation reports for 30 days. Minimal public decision records without subject/resource data follow repository history. No customer data in Git or public receipts. | Application diagnostics are bounded and best effort. Host-generated logs, destinations and actual retention must still be verified. |
| RP-09 | Account for provider recovery copies separately. Accept no claim of complete erasure within 24 hours unless the recovery-copy behavior has been resolved. Keep a minimal restore-suppression record outside the restored database until its recovery horizon plus 24 hours has elapsed. | Operator must identify an existing approved private store and confirm its retention. No store or suppression mechanism has been created. |

## 2. Data and deletion boundaries

Hashes, case IDs and connection references are private linkable metadata, not anonymous data. The inspection layer stores authorization/operation state and compact user-reported summaries; it does not certify detector accuracy or client receipt.

| Data class | Purpose and retention clock | Active-database treatment |
| --- | --- | --- |
| `lab_consent` | Action, owner/case/session/connection, file/digest, viewed revision, predecessor and ticket hash. `created = expires - 60`. All states share `created + 86400`; consumption, withdrawal or renewal does not move the old row's deadline. | At boundary, unavailable through inspection reads. Delete by the boundary plus 15 minutes, or sooner under RP-04. Never retain a raw spending ticket. |
| `lab_receipts` | Consumption and, for drafts, retained sequence/report/summary. | Same deadline as its consent. A receipt is not proof of transfer or saving. |
| `lab_dispatch` | Initiation after media read, hash check and final live guards. | Same parent deadline. Delete child rows before parent consent; never preserve this marker as permanent delivery evidence. |
| `lab_views` | Browser-bound nonce plus case revision and retained trace head. | Proposed expiry: earlier of native session expiry and 24 hours after opening. Replacement, logout, erasure and receipt-removing cleanup invalidate it earlier. Add server timestamps/expiry checks; the current table has none. Reads do not refresh it. |
| Original PNG/chunks, native cases, grants, delivered reports and existing OpenCV observations | Existing native product purposes and contracts. | No deletion or retention change under this policy. Inspection cleanup must leave them unchanged. A whole-account deletion remains a separately authorized native lifecycle operation. |
| Diagnostic event | Fixed event/operation/phase/fault-kind plus approved host timestamp, without identity or payload. | At most 7 days in the approved sink; no exception object, path, body, ticket, digest, media or credential. Verify host-added fields too. |
| Validation artifacts | Synthetic-case evidence only. | Raw traces/screenshots, if unavoidable, private and at most 24 hours; redact cookies/headers/bodies before keeping a private 30-day report. Detailed reports never enter Git; a minimal non-personal public decision summary may remain with repository history. Public records contain test labels, hashes, counts and outcomes only. |
| Lifecycle work item | Authorized subject scope, event type and enqueue/deadline state, without payload or credentials. | Private and durable until verified completion; remove the work item immediately afterwards, retaining only the separately scoped suppression record when required. An overdue item is an incident, not an indefinite extension of the deletion target. |
| Restore-suppression record | Minimal affected account/case/connection references and erasure time/status, never tokens or payload. | Private, outside the database restore domain. Proposed maximum 31 days after the last operation that could create a recoverable pre-erasure copy, assuming the confirmed D1 horizon is no longer than 30 days. A different horizon requires a new decision. |

The SQL boundary is explicit: a consent is retained while `expires > now - 86400 + 60` and cleanup removes it at equality or below. At 120 retained consents, expired and hidden rows still count until cleanup. A 24-hour visibility window is not a storage TTL. Deleting rows does not promise immediate shrinkage of the database file or provider-level physical erasure.

## 3. Lifecycle handling

| Event | Immediate access behavior | Cleanup behavior proposed |
| --- | --- | --- |
| Consent expiry or withdrawal | No further spend. Reconcile any already consumed operation; never resend an original with a spent ticket. | Retain minimal history until the original 24-hour deadline. Withdrawal of authorization is not an account-erasure request. |
| OAuth refresh | Continue the same native connection identity using the current key/grant/scopes. | No purge and no deadline extension. Never confuse refresh's old-grant revocation with a real disconnection. |
| Browser logout / expired session | Old cookie/view/ticket use denied. A new valid owner session may open its own view and read permitted connection history. | Remove that session's view within 15 minutes. Other browser sessions' views and operation history keep their ordinary lifetime. |
| Scope or entitlement loss | Apply the native current-access guards immediately. | No retention extension; age out within 24 hours unless a higher-priority erasure event applies. Regaining an explicitly granted right is not a new lifetime. |
| Real connection disconnection | Deny the disconnected connection and its replacements; a new authorization cannot inherit its history or tickets. | Purge only that connection's experimental rows within 15 minutes. Preserve unrelated connection rows and all native data; invalidate case views if receipts were removed. The existing case-wide `erase` helper alone is insufficient for this selective task. |
| Case archive / issued report | Preserve the current inspection exclusion; do not alter native report access. | Purge that case's experimental views/operations within 15 minutes. Retain the native case, report and source media under their existing rules. |
| Account/case erasure | Fence inspection reads and writes before cleanup. | Capture the exact synthetic/authorized subject scope before deleting native parents. Erase affected experimental rows and verify zero matches, including orphans. Record the restore-suppression entry first. |
| Provider restore | Keep inspection traffic and cleanup-trigger side effects closed. | Reapply the external erasure ledger, purge expired rows and invalidate restored views before reopening. Do not recover spent authorizations as usable. Re-evaluate the suppression deadline if the restore creates new recoverable copies. |

## 4. Trusted cleanup operation

1. An approved service-side controller discovers a bounded page of case IDs from expired inspection consents, stale/orphan views and the private lifecycle queue. Do not rely only on `planner_cases`: a deleted native parent can leave experimental orphans. Do not accept case selectors or arbitrary SQL from a public request.
2. Choose one server time and cutoff for each case transaction. Start with at most 20 cases per pass, one case transaction at a time and no unbounded retry loop. The per-case row cap bounds ordinary work; unexpected legacy counts are an incident, not permission for a wider delete.
3. Keep view invalidation and child-before-parent deletion atomic. Routine cleanup and full case erasure can use the reviewed helper. Connection-selective erasure needs its own guarded implementation. Use confirmed subject references before native credentials/cases disappear.
4. Record redacted before/after counts and actual D1 rows read/written. Verify no expired target rows, dangling children or unauthorized native/unrelated-row changes. A successful call with zero changes is not proof that the intended target was found.
5. If a batch fails, retain the work item and verify rollback. Retry at the next bounded pass with backoff; never relax the cutoff, expand the subject or split a dependent transaction to get a green result. Two missed 5-minute passes stop new admission; an oldest-overdue age of 15 minutes breaches the deletion target and blocks readiness. Reconciliation reads may continue only under current access.
6. During an erasure incident, fence the affected subject and use the approved operator recovery path. Disabling the endpoint alone does not delete retained data. No administrator erase HTTP route, permanent cron, database drop, `VACUUM`, native-media deletion or paid resource is authorized by this document.

## 5. Recovery copies and host logs

Cloudflare documents D1 Time Travel recovery windows of 7 days on Free and 30 days on Paid. A logical row deletion therefore cannot be described as immediate removal from every recoverable copy. Confirm the actual account/database plan and any exports before approval; this preparation has not inspected hosted D1. No extra export, backup destination or longer retention is proposed. [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/).

Restoration testing must use only a separately approved disposable database containing synthetic data. Time Travel currently documents restoration of a database, not cloning it into a new database. Never restore the shared TEST or production database to exercise this plan. [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/).

Workers can add invocation metadata containing request URLs even when the application's diagnostic event is bounded. An inspection path contains a case ID. The future isolated harness must disable invocation logs/traces or prove suitable redaction across every retained destination; query-string redaction alone does not redact path segments. Confirm the existing sink's maximum 7-day retention and no unapproved export. If disabling invocation logs still leaves identifiers in custom-log metadata, disable that persisted destination or block activation. Best-effort asynchronous application logging is not a reliable erasure work queue. [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/).

## 6. Implementation and approval gate

Before a future hosted run: approve RP-01 through RP-09; implement view expiry/caps, bounded discovery/controller, durable lifecycle work, selective disconnection purge, restore suppression, original-admission/renewal behavior and cleanup health guards; review the exact schema and runtime diff; add local regressions and pass CI. An older experimental schema must not be silently dropped or upgraded by `CREATE TABLE IF NOT EXISTS`.

The [hosted validation plan](hosted-validation-plan.md) then requires a separate, resource-specific authorization. The current 90 passing local tests and Claude review cover runtime baseline `c4dfcaf`, not these future changes or this proposed policy. Approving a retention choice does not authorize deploying it.
