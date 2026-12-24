# Publishing from the cloud: Worker release and single writer (24 Dec 2026)

Status: **prepared and closed**. Nothing here has deployed a Worker, held a credential or touched a Google file. Started from the package Codex prepared on `4b6b57b2`. Javier's steps, in Spanish: [`activacion-movil.md`](activacion-movil.md). The current ways to deploy ([`../worker-deploy.md`](../worker-deploy.md)) and to write the workbook stay as they are.

| File | What it is |
|---|---|
| `.github/workflows/worker-rehearsal.yml` | Manual workflow: preflight, TEST, production |
| `.github/workflows/cloud-checks.yml` | Checks of this folder on pull requests, without environments or secrets |
| `inventory.json` | Reviewed Worker names, origins, databases, runtime and bundle hashes. `null` = not attested, and a release refuses |
| `tool/` | Locked Wrangler 4.168.0 and esbuild 0.27.7 |
| `build.sh` | Rebuilds a bundle, compares its hash and size, and compares it with what a Wrangler dry run would send |
| `release.mjs` | The release sequence, without network code |
| `cloudflare.mjs` | Live adapter: Cloudflare and GitHub reads over REST, writes only through Wrangler |
| `live.mjs`, `preflight.mjs` | Entry points |
| `writer.js`, `manual.gs`, `appsscript.json` | Single writer and its synthetic trial for Apps Script |

## Worker

Four independent locks keep a live release closed: `LIVE_RELEASE_OPEN = false` in `live.mjs`, the `null` attestations in `inventory.json`, the absent variable `WORKER_RELEASE_ENABLED`, and the absent environments and tokens.

Sequence, per environment, TEST first:

1. **Preflight.** Both environments must exist with Javier as the only reviewer, self-review prevented, no administrator bypass and only `main` allowed. It runs in a job that names no environment, because GitHub creates a missing one without protection.
2. **Gate.** The commit is the approved one, the head of `main`, and its CI on `main` is green.
3. **Bytes.** Locked toolchain without install scripts, tests, bundle rebuilt, hash, size and dry run compared.
4. **Authorization (live only).** Read from GitHub and from the active version, never from an input: account, Worker, database, bindings, origin, import mode, Stripe mode, who started the run and who approved it. No workbook import may be running or queued.
5. **Upload without traffic.** The new version must have the same runtime, bindings, variables (compared as hashes) and secret names as the active one.
6. **Activate.** The previous version is recorded first. If the answer is lost, the live state decides and nothing is sent twice.
7. **Check.** Health, report services, plan, anonymous 401 on a private route, and the same totals over HTTP and MCP as before the activation. If it fails, it returns to the recorded version, only while ours is the active one.
8. **Production** also needs the TEST receipt of the same run and TEST still running that version.

Receipts hold: contract, environment, commit, run, bundle hash, previous and new version, status and time. Statuses: `prepared`, `verified`, `rolled-back`, `uncertain`, `drift`, `unknown`, `rollback-unverified`. The last four stop everything for a person.

### Changes to the original package

- It refused every `*.workers.dev` origin, which is where both Workers live, so it could never have released. Now it accepts only the exact reviewed origin; version previews are still refused.
- An activation applied by Cloudflare whose answer was lost ended without reconciliation or rollback. Now the live state is read.
- `main` moving after the activation would have undone a healthy version. The commit is checked right before activating, not after.
- A missing environment would have been created without protection. The preflight prevents it.
- `npm install` ran install scripts in the job that would hold the token. Now there is a lockfile and `--ignore-scripts`.
- "TEST is synthetic" was assumed. TEST holds a copy of the catalogue, so what must be attested is that it holds **no customer data**. Nobody has done it yet.

### Before opening it (another reviewed pull request)

1. Attest `noCustomerData` for TEST and write both `accountSha256` (SHA-256 of the account id).
2. Refresh both `bundle` entries. They depend on `server/`, `tools/` and the public data they embed, so they go stale often; the workflow then stops.
3. Read the runtime of both active versions and compare it with `inventory.json`.
4. Create the tokens: account-owned, limited to one Worker each, with the lowest role that can deploy. Production also needs a metadata-only token for TEST. Whether a per-Worker role is enough to upload a version with a D1 binding has to be tried on TEST.
5. Stop any other way of publishing the Worker while a release runs. Cloudflare offers no compare-and-swap here, so a short window remains.
6. Decide on the grouping tags: Wrangler removes `cf:service` and `cf:environment` from a Worker that has them, outside versioning, and a rollback does not restore them. It does not affect the service.
7. Change `LIVE_RELEASE_OPEN`.

Known limits. A Worker rollback does not undo data. A new version may have a preview URL that uses the same database, as in the current procedure. The checks cannot see which version answered, only that the service is right. An import could start during the few minutes of a release; it is checked right before activating. `npm audit` reports a high advisory in `ws`, inside Wrangler's local development server, which is not used here; 4.168.0 is kept because it is the version proven by the current procedure.

**Approval by two identities.** With self-review prevented, whoever starts the run cannot approve it. Sessions of Claude act on GitHub as `integrarobot`, the same account as Javier, so they cannot start a run for Javier to approve. A second GitHub identity with write access is needed. Letting a bot start it to get around the rule would empty it of meaning.

## Single writer

`ready → pending → publication-hold → ready`. No other transition exists.

- The queue starts switched off and Atlas goes first.
- `pending` is stored before the write. Cells and receipt travel in one atomic request, so they exist together or not at all.
- After a timeout, the next run only reads. Cells and receipt present: verified. Anything else: held for a person, never sent again.
- The next batch waits until someone records an independent readback and the public checks.
- A lock turns away simultaneous runs, and the epoch turns away a writer of an earlier period **that uses this code**. It cannot stop the current writer, which does not read it: that one must be drained, disabled and proved unable to resume before any real use.

The trial uses a **new, empty, private** spreadsheet, never a copy of the workbook. There is no adapter for the real workbook. It would need: validation with `tools/workbook-plan.mjs`, fresh headers and previous values under the lock, exact ranges in one request, the receipt in the same workbook, quotas checked and its own authorization. Planned order: Atlas HMGMA, then the four plans of the confirmed queue (checking the overlap with [integrarobot/whyhumanoid#1132](https://github.com/integrarobot/whyhumanoid/pull/1132)), then Studies and Integrators after their corrections.

## Tests

```bash
npm ci --prefix ops/cloud/tool --ignore-scripts && npm ci --prefix server --ignore-scripts
```

```bash
node --test ops/cloud/*.test.mjs && python3 ops/cloud/gate-test.py && bash ops/cloud/build.sh test && bash ops/cloud/build.sh production
```

The Worker tests run the real Wrangler against a local imitation of Cloudflare and GitHub, written from what that Wrangler version sends and expects. They prove the sequence and the refusals. They do not prove that the real services answer the same way: the first real TEST release has to.
