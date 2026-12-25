# Publication admission: one coordinator for D1 and the site

**State: prepared, closed and on HOLD.** Nothing here is deployed, migrated, scheduled or connected. `PUBLICATION_OPEN` is `false`, no real destination is connected, and every test is synthetic. Merging this branch would not change how imports or the site work: the Worker check needs `IMPORT_ADMISSION=on` and migration 0019 guards no dataset by itself.

Run everything (Node 22.5 or later, no network, no credentials):

```
node --no-warnings --test ops/publication/*.test.mjs ops/cloud/pages-admission.test.mjs
cd server && node --no-warnings --test test/import-admission.test.js test/import-auth.test.js test/import-scoped.test.js test/scheduled.test.js
node ops/publication/package.mjs . <full commit id>
node --no-warnings ops/publication/surfaces.mjs <full commit id>
node ops/publication/estimate.mjs
node server/scripts/release-id.mjs [full commit id]
```

The database tests also run on Cloudflare's own D1 engine (workerd, on this machine: no account, network or charge). Install `miniflare@4` in any folder outside the repository and set `WH_D1_ENGINE=<that folder>` before the two test commands.

## How it works

1. **The workbook stays the inbox.** People keep editing it. `proposals.mjs` compares the last approved reading, the frozen reading and the workbook now, by stable id. Edits after the freeze wait for the next publication; conflicts, deletions, duplicate ids and header changes stop it. It never writes to the workbook.
2. **One turn.** `coordinator.mjs` reserves the only turn and gives each step its own increasing generation: for TEST and then for production, the Worker (only if it must change), a dry run and an import; and at the end the site. Editorial and code publications import nothing. The turn is held until the last step is reconciled.
3. **Signature per step.** An independent reviewer signs the exact run, commit, request, workbook, tab values, base and generation. The review key is separate from the tabs key. Without it no reservation reaches D1 and the site cannot be promoted. The site signature is checked, over the reserved snapshot, before the site row exists. A request limited to some ids is refused, and the import must repeat its dry run's request.
4. **D1 decides inside the import's own transaction** (migration 0019). An older Worker, a re-run or a batch already in flight cannot commit to a guarded dataset. The reservation names its datasets and whether it is a dry run, and the trigger compares them with what the import wrote. Datasets not listed in `import_guard_scopes` work as today.
5. **The site is one archive** (`package.mjs`), compiled from Git objects of one commit: fixed order and metadata, reviewed site roots, no links, private, hidden, duplicate or ambiguous files. `policy.mjs` also needs, for each file, a reviewed origin, an allowed format and content that matches it. Pages and site images may be new. Anything under `data/` and every PDF, CSV, archive, video or simulator file must be listed in `public-files.json`, except dated ETF cuts, which follow a fixed name. The policy that accepted a package is part of its identity. An editorial publication may change only `blog/`, `news/`, `newsletter/`, `companies/` and the sitemap; a code publication may not change `data/` except the release manifest.
6. **A lost answer is never repeated.** The step stays pending. Recovery reads the destination; it closes the step only if it was applied, or after a fence that makes it impossible. There is no timeout that frees the turn. What was observed is stored first, then D1 is reconciled, then the step is closed, so a cut at any point is finished by looking again.
7. **D1 and the site are not atomic together.** If production data is written and the site is not, both routes freeze. Only a new signed publication that names the frozen one can take the turn. A rollback is that: a new, higher generation with an earlier confirmed reading and package. `held` records what each guarded dataset holds in production. No turn is accepted unless its imports leave all of them with its snapshot, and rows, search documents, relations and dossiers are read back before promoting and before releasing the turn.

8. **The Worker is part of the version.** `server/scripts/release-id.mjs` gives one identity to all the code and data compiled into it. The bundle carries it and `GET /v1/release` answers it. A turn names the identity of its commit. Where the deployed Worker reports another one, the reviewer signs the exact bundle and it is deployed before that environment's imports. The site is neither promoted nor confirmed while production reports another identity, and a rollback restores Worker, data and site that were confirmed together. An unapproved Worker found in production freezes both routes. The identity names the sources; the reviewer builds the bundle from a clean `npm ci` and signs its bytes.

## What changed from the two proposals

They are the first commit of this branch, byte for byte. Defects found and covered by tests:

| Proposal | Problem | Now |
|---|---|---|
| D1 | The migration alone blocked every scope, and the Worker check was always on | Guard per dataset, empty by default, and `IMPORT_ADMISSION` off by default |
| D1 | A pending reservation could go back to ready or jump to reconciled; rows could be deleted and an old generation reused | One-way states, immutable binding, no deletion |
| D1 | No way to close a step that never answered | `hold` fences it: a late batch or a late reservation is refused |
| Pages | Pending could go back to ready, or be marked published without a receipt; the row could be replaced | One-way states, receipt required, one row per destination |
| Pages | After a refused promotion the row could never move again | `void`, only from ready or pending, keeping the same base |
| Pages | Expiry was checked before staging, not before promoting | Checked again before promoting |
| Pages | Exclusion was a flag set by the provider | `exclusionProblems` tries it on a disposable destination |

## Second review: five findings

`regressions.test.mjs` fails five of five on `7ac76f46` and passes here.

| Finding | Correction |
|---|---|
| A valid signature over another snapshot was admitted | Snapshot, base, scope, archive and signature checked before anything is admitted |
| A cut between reconciling D1 and closing the step left it pending for ever | Observation stored first; every later write can be repeated |
| A rollback without imports kept the new production data | The turn must cover every dataset that differs, through any number of failed recoveries, and production is read back |
| `data/private.xlsx` entered the package | Origin, format and content policy |
| Local `node_modules` link in Git | Removed, ignored and tested |

`public-files.json` lists what was **already public** at `4b6b57b2`. It is a starting line, not a review of each of those 1,131 files. A new one needs a change to the list, and the packager must run with the reviewer's copy of the policy, never the one inside the commit it packages. The text check looks for known private marks; it cannot recognise a private fact written in an ordinary page.

## Third review: fifteen findings on the first version of the Worker step and the Git site

An independent reviewer broke `4c4d0053` with working sequences. Corrected here, each with a test: a merge on top left the turn open for ever; an unapproved Worker freed the turn; the pushed commit was not bound to the signature; the declared Worker was not signed; the identity left out the entry files and some import forms; an approval did not expire while waiting; a rejected deployment had no end; a closed generation could be signed again; `_config.yml` was not checked; imitated messages counted; nobody watched the Worker; history could be replaced with `INSERT OR REPLACE`; and two tests did not check what they said.

The same reviewer broke the corrected version again in two high and three medium cases, also covered now: a site that Pages never builds, a Worker replaced while a turn is taken, a pull merge that hides the publication, a reviewed change of `_config.yml`, and an unapproved Worker accepted by naming it. A third pass found one more high case, a promotion closed while its Pages build could still end, and production data changed before the confirmation: both corrected with a test after that pass, not reviewed again.

**Open limit.** The identity names the sources, not the bytes. If a Worker already reports the release of the turn before its step starts, that answer does not prove that the reviewed bundle was deployed. The real destination must also compare the Cloudflare version id before and after.

Known costs of one version for everything: a change of Worker code merged without a deployment holds the editorial publications until a code turn deploys it, and an approval that expires before it starts obliges to cancel the turn.

## Site: the branch is the pointer

A Pages **deployment request** has no expected previous version and no fence, and its model fails four of the five probes. But this site is not deployed by request: Pages serves whatever `main` names, and Git can compare and move a branch in one operation. `git-site.mjs` uses that, with no new service, credential or cost:

| Need | How | Checked on a real Git server process |
|---|---|---|
| Nothing published early | The commit is checked and built on one machine; the only push is the promotion | The remote has the same references after staging |
| Refuse if another version is active | The push names the expected commit | A branch moved after the server received the push: refused |
| Close a generation | A commit with the same files moves the branch; anything prepared before is based on an old commit | Late push refused by the server, with and without the adapter |
| Only what was signed | The exact signed commit, whose Worker identity must be the one of the turn, over the current branch and with the reviewed `_config.yml` | Another commit with the same site, another Worker, another configuration or an older base: refused |
| Other people's commits | Publications and fences are looked up in the history and count only with their approval | A merge on top before the confirmation does not hide the publication; an imitated message has no effect |
| Know what visitors get | The last successful Pages deployment, not the branch | Pending while Pages is behind |

It passes the five probes. What Git does **not** give:

- **Approval.** `main` has no protection rule. Anyone with write access can push to it, and Git accepts that. `watch` sees it afterwards and stops both routes. Prevention needs one rule on `main`: only the promoting identity may push, and no forced pushes. That is a change of settings, for the owner to decide.
- **An old Pages build repeated by hand.** It can serve an earlier commit. `observe` and `watch` read the deployed commit, so it is seen, not prevented.
- **An instant change.** Pages takes one or more minutes, and the turn stays taken until it ends.
- A push signed with the workflow's own `GITHUB_TOKEN` does not start a Pages build. The promoting identity must be another one.

The five probes were run on disposable local repositories, never on GitHub. `observe` was also run, read only, against the real branch and its last deployment: both are `4b6b57b2`, and the package has the same hash as before. The Cloudflare design in `cloudflare-trial.md` remains an alternative, no longer a condition.

Measured on `main` at `4b6b57b2`: 7,142 files and an 828 MB archive, reproducible. The documented limit for a published site is 1 GB.

Two facts to solve in any destination:

- The public domain does not return the published bytes. Cloudflare adds agent metadata to every HTML page (463 bytes in 315 of 316 pages that differed) and protects an email address on `/about/`. The other files compared were identical. Verification must read the origin or the pointer, not the public edge.
- Jekyll renders `agents/guide.txt` as `/agents.md`, which the compiler reproduces exactly, and also serves an HTML version of other Markdown files (seen for `/agents/planner-intake.html`), which it does not. Decide whether those addresses are kept before leaving the branch source.

## What can be published today, with the circuit that already exists

This branch is not needed to publish one reviewed batch by hand. Read on 25 December 2026, without writing anything:

| Piece | State |
|---|---|
| Workbook read and import from the cloud | Works. `import-workbook.yml` ran twice against TEST as a dry run, for `integrators` and for the Deployments tabs, with no error |
| Site | Works. A merge to `main` publishes |
| Rows in the workbook | **Missing.** It holds 70 integrators and 857 deployment records, the same totals production serves. The reviewed batches are still private plans |
| Worker for general robotics providers | **Not confirmed.** A Worker built before #1137 refuses their status and the whole `integrators` import fails. `main` accepts it. The bundle rebuilt from `4b6b57b2` is byte for byte the one recorded on 24 December as pending |

**The one permission that would close the Worker gap from the cloud:** a Cloudflare token owned by the account, with scope *Specified Workers*, only the two existing ones (TEST and production), role *Editor*, and an expiry date. According to Cloudflare's documentation that role reads, updates and deploys those Workers and cannot create or delete any; it includes no D1, DNS, routes or billing. It has no price of its own. Going back is `wrangler rollback` to the version noted before, which does not undo D1. Without it, the same bundle can be deployed from the Mac or pasted in the Cloudflare editor by the owner.

Order for integrators: Worker of `main` in TEST and production; the workbook writer's turn, the write and its receipt; dry run and import in TEST, then in production; export and pull request; Worker again, because new providers change `data/companies/search.json` and `data/pages.json`, which are compiled into it. Until that last deployment, search does not know the new provider pages. Deployments needs the same without the first step.

## Minimum requirements for activation

All of them, in this order. Each needs its own authorisation.

1. **Independent review** of this branch, PASS on an exact commit.
2. **A rule on `main`** so that only the promoting identity can move it (see "Site"). Without it, exclusion depends on nobody else pushing.
3. **Coordinator host**: durable transactional storage outside Actions, reachable only by the operator. The review key and the tabs key are created there, at least 32 bytes each, different from each other and different in TEST and production. The Worker receives only its tabs key, `IMPORT_MAC_KEY`. Neither key ever enters Git, a log or an artifact.
4. **D1 in TEST**: apply migration 0019 with `import_guard_scopes` empty and confirm that imports behave as before. The triggers, `json_each` and the undoing of a whole batch are checked on the D1 engine itself, on this machine. What remains for the hosted service is its limits and latency. `import-workbook.yml` has no operation for this migration, so it needs a Cloudflare credential or a new operation.
5. **Worker in TEST** with `IMPORT_ADMISSION=on`, still with no guarded dataset. Then guard `deployments`, `entities`, `evidence-links` and `deployment-updates` together, and repeat there: old run, re-run, lost answer, unguarded scope and an older Worker version.
6. **Import workflow**: it must give its run id to the reviewer and wait for the reservation before calling the import. Today it calls at once, so a guarded import would be refused. This branch does not touch it.
7. **Worker deployment**: the turn has its step, but no destination connected to Cloudflare. A deployment there has no expected previous version, so nobody else may deploy during a turn, and an attempt without an answer is closed only when the reviewer signs that its run ended and what the Worker reports. `wrangler deploy` straight from `server/wrangler.toml` gives a Worker without identity: use the bundle of `build-dashboard.mjs`. The first Worker with `GET /v1/release` has to be deployed before it can be a baseline.
8. **Parallel simulation**: at least one Atlas and one editorial publication compiled and signed without any capacity to publish, with the package compared to the site being served.
9. **Production D1**: migration with the list empty, Worker with admission on, then the four Atlas datasets. Other scopes join one by one.
10. **Site switch**, only after 2, 7 and 8: no other route may publish. A push to `main` by anyone else, an old re-run, another workflow and a direct API call must each be shown to publish nothing. Main branch and workflow files need review without bypass.

The static exports stay an alternative route until step 10: a merge to `main` publishes whatever they wrote. `routes.mjs` warns in review if a workflow gains publishing authority; it does not stop a push, a repository administrator or someone with Cloudflare access.

## Going back

- **D1**: empty `import_guard_scopes`. Every scope works as before, at once and without a deployment, while the history stays. If the Worker check itself fails, set `IMPORT_ADMISSION` off as well.
- **Site**: until the switch, nothing to undo. After it, a signed `rollback` publication of the last good package.
- **Drift**: `watch` compares the site and the Worker being served with what was approved and freezes both routes if nobody was publishing. Restore the approved version, check it, and publish a recovery.
- Never delete reservations, reuse a generation or free a turn because time has passed.
