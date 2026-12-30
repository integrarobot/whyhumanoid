# Publishing from the cloud: Worker release and single writer (24 Dec 2026)

Status: **prepared and closed**. Nothing here has deployed a Worker or touched the workbook or production. The writer's synthetic trial ran once, on a private spreadsheet with fictional data: both phases passed on 24 December 2026, its temporary permission was revoked and it is not to be repeated ([result and limits](ensayo-escritor.md)). Started from the package Codex prepared on `4b6b57b2`. Javier's steps, in Spanish: [`activacion-movil.md`](activacion-movil.md). The current ways to deploy ([`../worker-deploy.md`](../worker-deploy.md)) and to write the workbook stay as they are.

| File | What it is |
|---|---|
| `.github/workflows/worker-rehearsal.yml` | Manual workflow: preflight, TEST, production |
| `.github/workflows/cloud-checks.yml` | Checks of this folder on pull requests, without environments or secrets |
| `inventory.json` | Reviewed Worker names, origins, databases, runtime and bundle hashes. `null` = not proved, and a release refuses |
| `tool/` | Locked Wrangler 4.168.0 and esbuild 0.27.7 |
| `build.sh` | Rebuilds a bundle, compares its hash and size, and compares it with what a Wrangler dry run would send |
| `release.mjs` | The release sequence, without network code |
| `cloudflare.mjs` | Live adapter: Cloudflare and GitHub reads over REST, writes only through Wrangler |
| `live.mjs`, `preflight.mjs` | Entry points |
| `writer.js`, `manual.gs`, `appsscript.json` | Single writer and its synthetic trial for Apps Script, closed (`TRIAL_OPEN = false`) |
| [`ensayo-escritor.md`](ensayo-escritor.md) | Private synthetic trial on Google Sheets. Both phases passed on 24 December 2026. Temporary consent revoked, trial closed |

## Worker

Four independent locks keep a live release closed: `LIVE_RELEASE_OPEN = false` in `live.mjs`, the four `null` proofs in `inventory.json`, the absent variable `WORKER_RELEASE_ENABLED`, and the absent environments and tokens.

Sequence, per environment, TEST first:

1. **Preflight.** Both environments must exist with Javier as the only reviewer, self-review prevented, no administrator bypass and only `main` allowed. It runs in a job that names no environment, because GitHub creates a missing one without protection.
2. **Gate.** The commit is the approved one, the head of `main`, and its CI on `main` is green.
3. **Bytes.** Locked toolchain without install scripts, tests, bundle rebuilt, hash, size and dry run compared.
4. **Intent (live only).** Account, Worker, database, bindings, origin, modes, who started and who approved are read from GitHub and from the active version, never from an input. Schedules must equal the inventory. No workbook import may be unfinished: each unfinished state is asked for, so an old waiting run counts. The way back and a unique mark for our upload are then **stored as an artifact before the first write**, and the next step refuses to run unless GitHub confirms it is there.
5. **Upload without traffic**, carrying the mark. Wrangler repeats a failed upload by itself, so a lost answer can leave none, one or several versions. The marked ones are listed and recorded. It goes on only if exactly one exists and it is the one Wrangler reported; otherwise `upload-uncertain`, with no traffic moved, and a person decides.
6. **Compare**: runtime, bindings, variables (as hashes), secret names, schedules, tags and other settings.
7. **Activate** once. The live state decides, not the answer, and nothing is sent twice.
8. **Check**: health, report services, plan, anonymous 401 on a private route, and the same totals over HTTP and MCP as before. Then the active version is read again.
9. **Roll back** only our own version, probe, and read the active version **again**. A third version means `drift`, and nothing else is deployed.
10. **Production** also needs the TEST receipt of the same run and TEST still running that version.

Receipts go to the run log as they happen and to the summary. They hold ids, hashes, a status and a time. Only `verified` and `rolled-back` end a run normally; `prepared` is a step. Any other status (`upload-uncertain`, `profile-drift`, `settings-drift`, `not-activated`, `uncertain`, `unknown`, `drift`, `rollback-unverified`) stops for a person.

**A Worker rollback restores code, bindings, variables and secrets of the version. It does not restore tags, schedules or D1 data.** Every receipt that follows a rollback says so in `notReverted`. Wrangler 4.168.0 removes the tags `cf:service` and `cf:environment` when the Worker has them, so a Worker with those tags is refused before the upload.

### Changes to the original package

- It refused every `*.workers.dev` origin, which is where both Workers live, so it could never have released. Now it accepts only the exact reviewed origin; version previews are still refused.
- An activation applied by Cloudflare whose answer was lost ended without reconciliation or rollback. Now the live state is read.
- `main` moving after the activation would have undone a healthy version. The commit is checked right before activating, not after.
- A missing environment would have been created without protection. The preflight prevents it.
- `npm install` ran install scripts in the job that would hold the token. Now there is a lockfile and `--ignore-scripts`.
- "TEST is synthetic" was assumed. TEST holds a copy of the catalogue, so what must be attested is that it holds **no customer data**. Nobody has done it yet.

### Blocked until proved

Each line is a `null` in `inventory.json`, or `writer.js`. A live run refuses while any remains. Each needs a reviewer, a date and evidence, by reviewed pull request.

| Block | What proves it |
|---|---|
| `testDatabaseHasNoCustomers` | A read-only check of the TEST database, by its id: accounts, newsletter, orders, questionnaires, Planner cases and intake files hold only known test identities. Record table names and counts, never addresses. Different ids alone do not prove it |
| `leastPrivilegeTokens` | Each token deploys its own Worker and is refused on the other, on D1 and on account settings, all tried on TEST first. Whether a per-Worker role can upload a version with a D1 binding is unknown |
| `sharedExclusion` | One lock shared by releases and imports. Today there is none: the release sees unfinished imports, but an import can start right after the check. The proposal is the concurrency group `workbook-import-<environment>` for both, first checking what a job that waits for approval does to queued imports: GitHub keeps one pending run per group, so a wrong use could cancel an import. It changes `import-workbook.yml`, a real automation, so it is not done here |
| `otherPublishersStopped` | Inventory of everyone who can publish (dashboard, local Wrangler, other tokens and sessions), with each one's access withdrawn or its last run finished, and an attempt refused. Cloudflare offers no compare-and-swap here |
| Real queue of the writer | See below |

Then, in the same pull request: write both `accountSha256`, compare runtime and schedules with both active versions, refresh the two `bundle` entries (they go stale whenever `server/`, `tools/` or the public data they embed change) and set `LIVE_RELEASE_OPEN`.

### Trial plan

Each step needs the previous one, Codex's review and Javier's authorization. None is authorized now.

1. Dry rehearsal with both protected environments and no token.
2. **Done, not to be repeated:** synthetic writer on a new private spreadsheet. Both phases passed on 24 December 2026 ([`ensayo-escritor.md`](ensayo-escritor.md)). Real concurrency, a real network cut, volume and exclusion against earlier writers remain unproved, and it authorises no use with the workbook.
3. Read-only proofs: TEST database, active runtime, schedules, tags, shape of the real answers (versions list with its message, script settings).
4. Shared lock with imports, as its own change.
5. Real release **on TEST only**, with production still closed: once normally, once with a forced failed check to see the rollback, and once started from an outdated state to see the refusal.
6. Production, only after reviewing the TEST receipts.

Known limits. A new version may have a preview URL that uses the same database, as in the current procedure. The checks cannot see which version answered, only that the service is right and which version is active. `npm audit` reports a high advisory in `ws`, inside Wrangler's local development server, which is not used here; 4.168.0 is kept because it is the version proven by the current procedure.

**Approval by two identities.** With self-review prevented, whoever starts the run cannot approve it. Sessions of Claude act on GitHub as `integrarobot`, the same account as Javier, so they cannot start a run for Javier to approve. A second GitHub identity with write access is needed. While Javier has only one, the environments keep their protection, no run is started and everything stays a simulation. The rule is not removed, and no bot starts runs to get around it.

## Single writer

`ready → pending → publication-hold → ready`. No other transition exists.

- The queue starts switched off. The first job must be exactly the approved one, by identity and digest, and it is checked again on every run: `synthetic-atlas-fixture` for the trial, `atlas-hmgma` for the real queue. The real digest is not approved, so a real queue cannot even be created. Synthetic and real jobs never mix.
- A cell counts as blank only when it is missing or an empty string. `0`, `false` or anything else stops the run without overwriting.
- `pending` is stored before the write. Cells and receipt travel in one atomic request, so they exist together or not at all.
- After a timeout, the next run only reads. Cells and receipt present: verified. Anything else: held for a person, never sent again.
- The next batch waits until someone records an independent readback and the public checks.
- A lock turns away simultaneous runs, and the epoch turns away a writer of an earlier period **that uses this code**. It cannot stop the current writers, which do not read it.
- A real queue therefore needs proof, writer by writer: when it was disabled, when its last run finished (after that), zero pending runs, zero offline retries, an attempt to resume that was refused, and who reviewed it. One proof per writer, matched by exact name, with none missing, repeated or extra. `REAL_WRITERS`, the list of who can write today, is `null` until it is reviewed: Codex's automation, sessions with the native connector, scripts on any computer, Apps Script triggers and people editing. A process on a computer that is switched off counts as pending until it is seen refused.

The trial uses a **new, empty, private** spreadsheet, never a copy of the workbook. The script creates it and asks only for `drive.file`: files that application created or was given by the user. That is a limit per application, not to one id, so the project must be new, private and never given a file; only then is the workbook out of its reach. Setup runs under one lock and records the creation before asking for it. An error that is not Google's exact refusal is inconclusive, never a pass. Three cells do not show real concurrency, volume or that earlier writers stopped. A real writer would need a wider permission and a separate decision. There is no adapter for the real workbook. It would need: validation with `tools/workbook-plan.mjs`, fresh headers and previous values under the lock, exact ranges in one request, the receipt in the same workbook, quotas checked and its own authorization. Codex reports (24 Dec 2026) that Atlas and pull request 1132 can use the existing official importer without migrating the Integrators Worker. What is missing is an authorised way to write the workbook from the cloud with exclusion. Planned order: Atlas HMGMA, then the four plans of the confirmed queue (checking the overlap with [integrarobot/whyhumanoid#1132](https://github.com/integrarobot/whyhumanoid/pull/1132)), then Studies and Integrators after their corrections.

### Requirement for a new master: static exports

Proposal, not implemented. A generation check in D1 covers imports only. Static files are a second way to the site: 26 of the 31 `tools/export-*.mjs` take a workbook export with `--from` and do not check which workbook or generation it came from. Other tools that write public files from an export, such as `tools/manufacturing.mjs` and `tools/sync-humanoids.mjs`, need the same review.

Before any new master is used, publishing must refuse an export unless its generation is the current one and an HMAC of its content, tab by tab, matches the writer's receipt. The key and the values stay out of Git, logs and artifacts. None of these paths changes for now.

## Tests

```bash
npm ci --prefix ops/cloud/tool --ignore-scripts && npm ci --prefix server --ignore-scripts
```

```bash
node --test ops/cloud/*.test.mjs && python3 ops/cloud/gate-test.py && bash ops/cloud/build.sh test && bash ops/cloud/build.sh production
```

The Worker tests run the real Wrangler against a local imitation of Cloudflare and GitHub, written from what that Wrangler version sends and expects. They prove the sequence and the refusals. They do not prove that the real services answer the same way: the first real TEST release has to.
