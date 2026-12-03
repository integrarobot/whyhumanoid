# Deploying the Worker from a reviewed commit (27 Nov 2026)

The Worker runs from two single-file bundles built by `server/scripts/build-dashboard.mjs`:
- production: `dist/worker.dashboard.js`, the backend with the app embedded;
- test: `dist/worker.staging.js`, the backend with the pinned public site.

A deployment is correct only when the bytes that reach Cloudflare are the reviewed bytes, and someone has read them
back to show it.

## 1. Rebuild and check the bytes

Start from a clean checkout of the reviewed commit. Any path works, including one with spaces, non-ASCII letters or
`?`: since 27 Nov 2026 the script hands esbuild real filesystem paths, and `server/test/build-dashboard.test.js`
covers that case.

```bash
cd server && npm ci
```

```bash
mkdir -p /tmp/esb && (cd /tmp/esb && npm i esbuild@0.27.7) && node scripts/build-dashboard.mjs /tmp/esb/node_modules/.bin/esbuild && node scripts/build-dashboard.mjs /tmp/esb/node_modules/.bin/esbuild --staging
```

```bash
sha256sum dist/worker.dashboard.js dist/worker.staging.js && wc -c dist/worker.dashboard.js dist/worker.staging.js
```

Toolchain:
- esbuild 0.27.7, on Node 22;
- from `server/package-lock.json`: stripe 23.1.0, @modelcontextprotocol/sdk 1.32.2, zod 3.25.76.

The hashes must equal the row for that commit in the table at the end. If they differ, stop.

## 2. Proven path: Wrangler versions (Codex, 27 Nov 2026)

On 27 Nov 2026 the dashboard editor failed repeatedly to take the bundles of about 1.1 MB built after PR 187 embedded
the Reports atlas. That is what was observed on this upload; no general Cloudflare size limit has been established.
With Javier's authorization, Codex deployed main 64ccd65 this way:
- TEST version 9e507e1b, deployment 14e71f5d at 08:16:41 UTC;
- PROD version ff0eb084, deployment 3e75ccf0 at 08:19:43 UTC.

**Authentication.** `wrangler login` is an OAuth sign-in, and Wrangler stores its credentials on that machine (Codex
used `--use-keyring`). The scopes granted were User Read, Account Read, Workers Scripts Write and background access.
Billing and D1 write were not granted.

**Steps.** Do TEST first, then PROD, with wrangler 4.168.0.

1. **Read the active version.** Use the CLI to read its runtime (compatibility date, flags, usage model) and its
   bindings. Make `server/deploy/prebuilt.toml` match it. On 27 Nov 2026 both Workers ran with
   `compatibility_date` 2026-11-13, no flags and usage model standard.
2. **Check the bytes, then upload a version without traffic.** The dry run writes the exact file Wrangler would
   send:

   ```bash
   npx -y wrangler@4.168.0 deploy --config deploy/prebuilt.toml --env test --keep-vars --dry-run --outdir /tmp/wr-test
   ```

   Compare that file byte for byte with the reviewed local bundle from section 1: same length and same SHA-256. Then
   upload the same file; `no_bundle` sends it as built:

   ```bash
   npx -y wrangler@4.168.0 versions upload --config deploy/prebuilt.toml --env test --keep-vars --strict
   ```

   Wrangler 4.168.0 keeps secrets and sends no observability change on a version upload. It does not touch triggers.
3. **Compare before activating.** Check that the new version's bindings, vars and runtime are identical to the
   active version. Wrangler should report "No non-versioned settings to sync".

   The script tag or etag that `versions view` shows is Cloudflare's own identifier, not the SHA-256 of the file. This
   path does not download or hash the remote code: the byte check is the dry-run file against the local bundle, before
   the upload.
4. **Activate.** `npx -y wrangler@4.168.0 versions deploy <version-id>@100% --config deploy/prebuilt.toml --env test`
5. **Check.** Use the same checks as for the editor path, listed below.

**Rollback.** `npx -y wrangler@4.168.0 rollback --config deploy/prebuilt.toml --env <env>`.

## 3. Earlier path: dashboard editor, with a full read-back

Codex deployed TEST 1ac00a70 and PROD 8171c73c this way on 27 Nov 2026.

1. Open the bundle in a native text editor (TextEdit on macOS), select all and copy.
2. In the Cloudflare dashboard (Workers & Pages, the Worker, Edit code), replace the whole file with the clipboard.
3. **Read back before deploying.** Copy the editor's entire contents back out and compare them byte for byte with the
   local bundle: same length and same SHA-256. If anything differs, do not deploy.
4. Deploy, TEST first, then PROD.

Checks after either path:
- `/health`, `/v1/datasets`, `/v1/billing/plan` and the report services;
- an anonymous paid-detail request answers 401;
- MCP `tools/list`;
- Reports search;
- the Muse challenge (section 4).

`/app/` on the PROD Worker answers 404 by design: the production app is served from whyhumanoid.com/app/. The TEST Worker
serves its app on purpose.

## 4. Muse challenge

```bash
curl -sS -D - https://whyhumanoid-premium.javier-198.workers.dev/.well-known/muse-challenge/0f4b178779974ebde7e015a3353e0c0167fbf88f0afa2ca08aa90379b8c09dcb
```

Expected:
- status 200;
- `content-type: text/plain; charset=utf-8`;
- body exactly `muse-challenge=0f4b178779974ebde7e015a3353e0c0167fbf88f0afa2ca08aa90379b8c09dcb`, with no newline.

Observed by Codex on 27 Nov 2026: 200 with that body, on TEST and on PROD. Muse then showed the challenge as Verified.
The challenge expires on 3 Dec 2026 at 19:32 Europe/Madrid.

## 5. Planning assistant of the Deployment Planner (3 Dec 2026)

The assistant (`server/src/planner/assistant/`) answers only when both of these are present on a Worker. Either one
missing: the app shows "not available" and no provider call is made.

- Secret `OPENAI_API_KEY`. **Already configured on both Workers** by Codex on 3 Dec 2026 as a Worker secret (a
  secret-only change to each baseline: TEST version `d9f79613-dd12-49e5-ae9e-8e182974088a`, PROD version
  `cd0b9036-cc32-45ad-b55b-76233dc5a93e`). It is not a step of this rollout; Wrangler versions with `--keep-vars`
  keeps it. Never in `wrangler.toml`, Git or a log.
- Variable `PLANNER_ASSISTANT_ENABLED = "true"`, set only at step 4 below.

Order, TEST first and then production in the same phases. Codex deploys.

1. Install the reviewed server with the assistant off: the bundle with Wrangler versions and `--keep-vars` (section 2,
   `deploy/prebuilt.toml`, esbuild 0.27.7, Wrangler 4.168.0), with `PLANNER_ASSISTANT_ENABLED = "false"` (or absent).
   The migration route `POST /v1/admin/schema/planner-assistant` only exists in this server, so it must be installed
   before step 2.
2. Run the migration with the import workflow, operation `schema-0011` (the same OIDC route as `schema-0010`): a dry
   run, then the real run, then a rerun that must report `existed`.
3. Check that the app still shows the assistant as not available and that the Planner works as before.
4. Set the first-rollout variables below and `PLANNER_ASSISTANT_ENABLED = "true"`.
5. Verify TEST: one question from the TEST app with a synthetic case, its answer, sources and drafts, and the usage
   counters.
6. Production: steps 1 to 5 again, in the same order.

First-rollout limits (operational limits for the first weeks, not a commercial plan or a promise to customers; the code
defaults in `server/src/planner/assistant/budget.js` stay higher and apply only when a variable is absent):

| Variable | First rollout | Code default |
|---|---|---|
| `PLANNER_ASSISTANT_ACCOUNT_DAILY_REQUESTS` | 20 | 40 |
| `PLANNER_ASSISTANT_SERVICE_DAILY_REQUESTS` | 100 | 400 |
| `PLANNER_ASSISTANT_ACCOUNT_DAILY_TOKENS` | 200000 | 400000 |
| `PLANNER_ASSISTANT_SERVICE_DAILY_TOKENS` | 1000000 | 4000000 |
| `PLANNER_ASSISTANT_REASONING_EFFORT` | low | low |
| `PLANNER_ASSISTANT_MAX_OUTPUT_TOKENS` | 4000 | 4000 |

Other variables keep their defaults:

| Variable | Default |
|---|---|
| `PLANNER_ASSISTANT_MODEL` | `gpt-6.2-sol` |
| `PLANNER_ASSISTANT_TIMEOUT_MS` | 40000 |
| `PLANNER_ASSISTANT_MAX_TOOL_ROUNDS` | 3 |
| `PLANNER_ASSISTANT_ACCOUNT_CONCURRENT` | 2 |

"Requests" are provider calls: one question can use up to four (three tool rounds and the answer).

Each call reserves an upper bound of its tokens before it is made: the UTF-8 bytes of the whole request, plus fixed
framing, plus `max_output_tokens`. It then settles at the usage the provider reports. The token ceilings therefore bound
tokens; they are not a guaranteed monetary ceiling.

Live checks so far. The project's first real API calls were made by Codex on 3 Dec 2026, on head 33ee3b44, with
synthetic data: one question, two provider calls (one tool round and the answer), HTTP 200, 6430 tokens. It covered the
backend only, before the UI existed, and nothing was deployed. The browser checks and server tests use a scripted
provider: mocked responses alone are not a live check, so step 5 is still needed on TEST and then on production.

## Recorded bundles

| Commit | Content | PROD `worker.dashboard.js` | TEST `worker.staging.js` |
|---|---|---|---|
| main 1830a31 (server identical to 71cdac5) | PR 172 scoped stocks-humanoids import, PR 175 Muse challenge. **Deployed 27 Nov 2026** (PROD 8171c73c, TEST 1ac00a70) | 930,151 bytes, `291b9f9747fa9699805f6c263383f32a07b56ec1e388d466e6def275f89e55f1` | 816,855 bytes, `92566467a2633dbabd09011fb9e17607ef1286c1aeffdd0667cdb494cfded666` |
| main 64ccd65 (adds PR 188 countries and E0-E5) | deployed with Wrangler versions on 27 Nov 2026 (TEST 9e507e1b, PROD ff0eb084) | 1,150,891 bytes, `047622e339507ab0f504f95bac4f8a9bd7b01b8136bd170bf1c923c9793b936d` | 1,036,845 bytes, `af83093b180e4f1937fea1d1a6aa18f0c2058f76341c1cf2e254f446a87487a8` |
| PR 185 head 4692a58 (adds the `integrators` scope) | reviewed; merged into main 8353f73 | 930,165 bytes, `39d0d4fc23154de72ecc87af09085cff1570ccd9158be9641305ec61c3f18942` | 816,869 bytes, `beda05c4f2413f58430d2305d37512700c12ad2e0e1e7c3176bb7cb184e5ad45` |
| main 8353f73d53c8eb30d9d9779ffd57f110decae306 (PR 187 Reports search, PR 185 integrators scope and build paths, PR 186 docs) | built independently by Claude and by Codex on 27 Nov 2026, same bytes; superseded before deployment by main 64ccd65 | 1,150,751 bytes, `effa25de68a1bc399bd900455ae5565624632e3643edf22222b39218e81161f7` | 1,036,910 bytes, `c28dcf31023624833bb16e588d42baa0b7fe31a87aeeea03fb1a1a58903e349f` |
| PR candidate b182f195 (Planner company sector; server identical to its later docs-only heads) | candidate awaiting review, not deployed; base main 6dd3190a, whose `server/src`, `server/package-lock.json` and `server/deploy` equal the active TEST and PROD build 37a05bd0. Built with esbuild 0.27.7 and checked with the Wrangler 4.168.0 dry run (`deploy/prebuilt.toml`, `--keep-vars`): same bytes. A merge commit reproduces these bytes only while its `server/` tree equals this head's. TEST needs `STAGING_SITE_COMMIT` moved forward to the merged commit so its app has the new field | 2,905,680 bytes, `f0a2c3817a971fc6dbdd3112b5920dbc52212a51c3ef4968013632b61d6260be` | 2,571,537 bytes, `2ed3dd2cdcf68e34480c47c3a5aff4425c129f0fdd0087ea46062ae02e65db85` |

On 27 Nov 2026 both rows were rebuilt, with the corrected script, from a folder named `Why Humanoid? Ñandú`. Every
hash matched the table. Later reviewed heads add their own row.

## Manufacturing HTTP/MCP release, 3 December 2026

Reviewed and deployed source: main `757fd73edb1210b483510dbd50fde2118500a424` (PR 529). PR and main CI succeeded; 499 server tests and 17 agent/web/CSP checks passed. The source includes the approved concurrent public-route metadata update; no other backend source feature is added by that integration.

| Bundle | Bytes | SHA-256 |
|---|---|---|
| PROD `worker.dashboard.js` | 3,088,787 | `28d8d1447ff3fc5492375cc03bdf4a0fd865e319e64729e551bde15a30eb3fc1` |
| TEST `worker.staging.js` | 2,723,079 | `48ac46a6d2f5eb10727de417e0d4365cde3040b24b230c5c35ebeebd926e93fe` |

TEST version `1b4d827b-0e1c-4372-8a43-99e20ad832b6` passed 15 live HTTP/MCP checks before production version `be7cab7d-bc9c-4962-bf31-b605b56c24d9` was activated. Production passed the same 15 checks. Runtime, all existing secrets/variables, other settings and schedules were preserved; only TEST's `STAGING_SITE_COMMIT` advanced. Both prebuilt dry-run files matched the reviewed bytes. No schema or data import. The live manufacturing source is the website's validated public snapshot. See `ops/manufacturing/2026-12-03-api-mcp.md`.
