# Client projects and delegated Planner intake

User-directed first delivery, 3 December 2026. A project identifies the deployment client separately from the integrator/lead organisation. Existing subscription and delivered-case entitlements continue to apply. No pricing, payment or client collaboration changes.

## Changes

The owner selects optional `write`, `media` and `request` scopes alongside the existing revocable read grant, separately per project and API key. Existing read grants gain no write permissions. Scope changes and revocation use the existing case write guard. HTTP and MCP invoke the same intake service and enforce current access and entitlement on each request.

`edit_deployment_plan` writes a context patch and up to 20 draft records in one transaction at an expected case revision, including a retry record bound to credential and canonical payload. Omitted values remain; invalid batches change nothing; duplicate retries replay; changed payloads cannot reuse a retry key. Local aliases connect records created in the same batch. Existing record edits reset review status to their initial draft status. Client decisions and declared pilot progress remain outside delegated draft editing. The source note and credential identity are retained privately.

Original photos and videos are stored in the existing private D1 database, in 32 KiB chunks. No new cloud bucket or credentials. Reads fetch at most 32 chunks (1 MiB of binary) per D1 result, avoiding one large decoded number-array response alongside the final file buffer. Start/chunk/complete operations are resumable under the same credential and operation key. Duplicate chunks must match. Completion validates length, SHA-256, basic format signature and case revision. This is file integrity checking, not visual analysis, media decoding validation or engineering evidence. Existing visual-evidence observations remain separate and compatible with the same submitted scope. The browser uploads directly; compatible agents can supply bytes through MCP. ChatGPT hosts can use the native `openai/fileParams` tool to pass a temporary signed URL and file id. Only HTTPS OpenAI file-service hosts are fetched, without credentials or redirects, under a 15-second deadline and streamed 20 MiB limit. Optional metadata is inferred from the file signature. The signed URL is never stored; retries bind a SHA-256 reference of the host file id to the credential family, operation and task. Writes batch 32 chunks per statement (at most 66 bindings) and at most two statements per D1 call, bounding expanded BLOB memory; completion applies the same hash/revision checks. Claude custom connectors without file transfer use the web form.

Limits: 20 MiB/file, 12 files and 64 MiB per project, 128 MiB per account, 512 MiB service-wide in this first store. Quotas include reserved uploads. Unfinished reservations retain their quota until resumed or administratively removed; there is no automatic garbage collection or permanent-file deletion UI in this delivery. Do not silently remove files referenced by submitted scopes. For larger sources, existing authorised evidence links remain available. Agent calls retain normal key rate limits. A server capacity error means no successful attachment; never report it as uploaded.

The report readiness view and submission use the same case and include a server-derived attachment manifest (stable id, name, task, hash and source note) in the immutable submitted answers. The report renderer includes that manifest. Operator access to original media requires the existing authenticated passkey reviewer session and a request whose submitted manifest includes that exact id and hash. Later uploaded files are not implicitly available to that request. The existing report review and pre-payment workflow remains, including its one-open-diagnostic-per-account rule. Requesting creates no charge or order. Multi-client simultaneous report intake, shared accounts, invitations and autonomous report production are separate changes.

## OAuth connection

The dedicated protected resource is `/mcp/planner` on the existing Worker host. `/mcp` retains the public catalogue and explicitly configured Bearer-key clients. Unauthenticated Planner MCP calls return a Bearer challenge with protected-resource metadata. OAuth discovery, dynamic public-client registration, S256 PKCE, exact registered redirect matching and resource binding are implemented in `server/src/planner/intake/oauth.js`. Authorization uses the existing first-party browser sign-in, followed by explicit per-project consent. Client names are self-declared; the consent displays the callback host.

Scopes are `catalogue:read`, `planner:read`, `planner:write`, `planner:media`, `planner:request`. Project read is preselected; other capabilities need selection. Consent and token exchange recheck ownership and the active Planner right. Access tokens last one hour, are confined to the canonical resource and cannot authenticate unrelated HTTP APIs. Refresh tokens rotate once and expire 30 days after the original consent. A D1 batch claims and issues once; owner key/grant revocation stops access and refresh across the whole connection, including a key or grant captured before renewal. Disconnection remains effective while the intake flag is off. Token storage uses hashes only. Rotation retains a connection-level request budget and retry identity, so a draft retry or media reservation survives access-token renewal. Registration and authorization have network/global rate and capacity limits. Dynamic client metadata URLs are not fetched. These tables are part of the additive schema 0015, applied and verified in TEST and production on 4 December 2026 (Europe/Madrid).

## Routes and client setup

Public client guide: `/agents/planner-intake.md`. Project routes live under `/v1/planner/cases/<id>/intake/`: `draft`, `media`, `media/begin`, `media/chunk`, `media/complete`, `media/<id>`, `readiness`, `request-report`. The request-scoped reviewer download is `/v1/ops/planner/requests/<request-id>/media/<media-id>`.

The canonical model reports `agent_intake_enabled`. The internal assistant receives attachment metadata explicitly labelled as metadata, not media contents. No external conversation is imported without the user or agent supplying its relevant context. A browser tab does not implicitly grant an MCP client access.

## Release procedure

1. Review the branch and pass server tests, the real-browser intake verifier, existing Planner regression, app build, public guard, CSP checks and both Worker bundle builds.
2. Use a reviewed PR against main and the existing release process. The operation-evidence feature (0012), now integrated in main, is preserved; its configuration and data must not be reset. This delivery adds private originals and delegated intake without changing its visual analysis rules.
3. When shared TEST is occupied, upload a version preview with fixed alias `planner-intake-561`, preserving active settings and runtime while overriding only the preview app/resource URLs and intake flag. Use the fixed `intake_preview=true` workflow option for TEST/schema-0015 only; imports, production and combined previews are rejected. This preview uses the existing TEST database without changing the active Worker or its schedules. Verify the isolated preview before the production release.

   Otherwise install reviewed TEST Worker bytes with `PLANNER_AGENT_INTAKE_ENABLED=false` or absent. Preserve runtime, secrets, all unrelated variables and bindings. Apply only schema-0015 using the import workflow: target test, operation schema-0015, scope all, no ids, dry_run=true then false. Repeat to prove idempotency. This reads no workbook.
4. Enable `PLANNER_AGENT_INTAKE_ENABLED=true` only once all seven tables exist. Verify with a strictly fictional account and source material: UI, real MCP client, separate scopes, completed/replayed batch, image/video round trip, frozen report request, cross-project denial and revocation. No actual charge, real customer file or client message.
5. Publish the compatible frontend and repeat the reviewed migration, activation and checks in production. Read back deployed settings and compare the app and reviewed bytes. Feature activation is not proven by a Git merge.
6. Roll back by disabling only the intake flag. Existing projects and read grants remain. Preserve stored media and request history.

## Checks

- `node --no-warnings --test server/test/*.test.js`
- `NODE_PATH=<tooling>/node_modules node tools/verify-planner-intake.mjs --shots <private-directory>`: real browser PNG and WebM, private byte comparison, reload, mobile and report request; no external model/mail/payment.
- `node tools/verify-planner.mjs`: existing regression.
- `node tools/build-app.mjs --check`, public guard, CSP tests and checker.
- Schema SQL is matched against `server/migrations/0015_planner_agent_intake.sql`. The import workflow tests exercise all existing schema operations plus 0015 without the workbook path.

These checks establish software behaviour on synthetic data. They do not establish that every ChatGPT/Claude host can transfer a chat attachment, that the internal assistant sees original image bytes, or that a robot can perform a task.

Native file source diagnostics: `unsupported_file_host` includes `file_source` with a rejection reason, scheme and hostname only. It never echoes user information, signed paths, query strings or the file id. No rejected source is fetched or reserves media quota. Use this diagnostic to identify a real host contract mismatch before changing the file-service allowlist; a passing local-file bridge does not prove that attachments from a ChatGPT conversation use the same source.

## First publication, 4 December 2026

PR 561 was incorporated into PR 553, preserving its history through `357d7b3e1` and the combined source `90a6f336`. Combined CI 47219339211 and intake CI 47219105060 passed. The coordinator installed the shared Worker with new features off; this delivery applied only `schema-0015` through the main import workflow. TEST runs 47222387744 / 47222596553 / 47222909787 and production runs 47223100925 / 47223241623 / 47223477937 reported seven planned, seven created and seven existing tables. The repeat skips an empty D1 batch, which D1 rejects. No workbook was read.

TEST `2c4e516f` and production `bb555da3` passed 15 HTTP checks each, including the actual authorization endpoint, discovery/PKCE, registration, consent authentication boundary and reviewed app bytes. Production activation kept report enrolment separate while its scheduler propagated. The first publication used coordinated active Workers; the isolated preview mechanism remains available and was not needed for this publication.

The full private intake path was verified using synthetic data on the canonical server and Chromium, with the official MCP SDK; completed original bytes also round-tripped through local workerd/D1, including a 20 MiB native-file import. Counts: 917 Planner regression, 30 intake browser and 24 physics browser checks. These are not a live session inside ChatGPT or Claude. Clients without chat-file transfer use the web form. No real purchase, customer file or diagnostic request was created by this delivery's remote probes.
