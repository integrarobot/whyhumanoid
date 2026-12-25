# Publication admission: one coordinator for D1 and the site

**State: prepared, closed and on HOLD.** Nothing here is deployed, migrated, scheduled or connected. `PUBLICATION_OPEN` is `false`, there is no adapter for a real destination, and every test is synthetic. Merging this branch would not change how imports or the site work: the Worker check needs `IMPORT_ADMISSION=on` and migration 0019 guards no dataset by itself.

Run everything (Node 22.5 or later, no network, no credentials):

```
node --no-warnings --test ops/publication/*.test.mjs ops/cloud/pages-admission.test.mjs
cd server && node --no-warnings --test test/import-admission.test.js test/import-auth.test.js test/import-scoped.test.js test/scheduled.test.js
node ops/publication/package.mjs . <full commit id>
node --no-warnings ops/publication/surfaces.mjs <full commit id>
node ops/publication/estimate.mjs
```

## How it works

1. **The workbook stays the inbox.** People keep editing it. `proposals.mjs` compares the last approved reading, the frozen reading and the workbook now, by stable id. Edits after the freeze wait for the next publication; conflicts, deletions, duplicate ids and header changes stop it. It never writes to the workbook.
2. **One turn.** `coordinator.mjs` reserves the only turn and gives each step its own increasing generation: TEST dry run, TEST import, production dry run, production import, site. Editorial and code publications have the site step only. The turn is held until the last step is reconciled.
3. **Signature per step.** An independent reviewer signs the exact run, commit, request, workbook, tab values, base and generation. The review key is separate from the tabs key. Without it no reservation reaches D1 and the site cannot be promoted. The site signature is checked, over the reserved snapshot, before the site row exists. A request limited to some ids is refused, and the import must repeat its dry run's request.
4. **D1 decides inside the import's own transaction** (migration 0019). An older Worker, a re-run or a batch already in flight cannot commit to a guarded dataset. The reservation names its datasets and whether it is a dry run, and the trigger compares them with what the import wrote. Datasets not listed in `import_guard_scopes` work as today.
5. **The site is one archive** (`package.mjs`), compiled from Git objects of one commit: fixed order and metadata, reviewed site roots, no links, private, hidden, duplicate or ambiguous files. `policy.mjs` also needs, for each file, a reviewed origin, an allowed format and content that matches it. Pages and site images may be new. Anything under `data/` and every PDF, CSV, archive, video or simulator file must be listed in `public-files.json`, except dated ETF cuts, which follow a fixed name. The policy that accepted a package is part of its identity. An editorial publication may change only `blog/`, `news/`, `newsletter/`, `companies/` and the sitemap; a code publication may not change `data/` except the release manifest.
6. **A lost answer is never repeated.** The step stays pending. Recovery reads the destination; it closes the step only if it was applied, or after a fence that makes it impossible. There is no timeout that frees the turn. What was observed is stored first, then D1 is reconciled, then the step is closed, so a cut at any point is finished by looking again.
7. **D1 and the site are not atomic together.** If production data is written and the site is not, both routes freeze. Only a new signed publication that names the frozen one can take the turn. A rollback is that: a new, higher generation with an earlier confirmed reading and package. `held` records what each guarded dataset holds in production. No turn is accepted unless its imports leave all of them with its snapshot, and rows, search documents, relations and dossiers are read back before promoting and before releasing the turn.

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

## GitHub Pages: HOLD

| Need | GitHub Pages | Basis |
|---|---|---|
| Whole package | Yes, one artifact per deployment. Atomic change at every edge: not documented | Documentation |
| Refuse if another version is active | No. The deployment request takes artifact, environment, build version and OIDC token, no expected previous version | Documentation |
| Refuse an old run | Not by itself. An environment reviewer or a custom protection rule can stop each run, but after approval nothing checks the order | Documentation and inference |
| Fence a request on its way | Cancel exists; no documented guarantee that it did not publish | Documentation and inference |
| Single route | Not today. Runs of `pages-build-deployment` follow each push to `main`, so a merge publishes | Observed |

The Pages model fails four of the five probes. A single external promoter would reduce the risk but would not give the missing refusal. Settings could not be read from here.

Measured on `main` at `4b6b57b2`: 7,142 files and an 828 MB archive, reproducible. The documented limit for a published site is 1 GB.

Two facts to solve in any destination:

- The public domain does not return the published bytes. Cloudflare adds agent metadata to every HTML page (463 bytes in 315 of 316 pages that differed) and protects an email address on `/about/`. The other files compared were identical. Verification must read the origin or the pointer, not the public edge.
- Jekyll renders `agents/guide.txt` as `/agents.md`, which the compiler reproduces exactly, and also serves an HTML version of other Markdown files (seen for `/agents/planner-intake.html`), which it does not. Decide whether those addresses are kept before leaving the branch source.

**Next step that would lift the HOLD:** authorise one isolated Cloudflare TEST with a synthetic site: a Durable Object that holds the turn and the active pointer in the same transaction, private immutable versions in R2, and a Worker that serves only the version the pointer names. Then run `exclusionProblems` against it. PASS means zero problems plus a killed process and a lost answer recovered. No domain, Pages setting or real data takes part. Design, limits and cost: `cloudflare-trial.md`.

## Minimum requirements for activation

All of them, in this order. Each needs its own authorisation.

1. **Independent review** of this branch, PASS on an exact commit.
2. **Destination with real exclusion**: the TEST above in PASS. Until then no site promotion.
3. **Coordinator host**: durable transactional storage outside Actions, reachable only by the operator. The review key and the tabs key are created there, at least 32 bytes each, different from each other and different in TEST and production. The Worker receives only its tabs key, `IMPORT_MAC_KEY`. Neither key ever enters Git, a log or an artifact.
4. **D1 in TEST**: apply migration 0019 with `import_guard_scopes` empty and confirm that imports behave as before. Confirm on real D1 that the triggers accept `json_each` and that an abort undoes the whole batch: here both were checked only on SQLite.
5. **Worker in TEST** with `IMPORT_ADMISSION=on`, still with no guarded dataset. Then guard `deployments`, `entities`, `evidence-links` and `deployment-updates` together, and repeat there: old run, re-run, lost answer, unguarded scope and an older Worker version.
6. **Import workflow**: it must give its run id to the reviewer and wait for the reservation before calling the import. Today it calls at once, so a guarded import would be refused. This branch does not touch it.
7. **Third route**: some Atlas data is compiled into the Worker and changes only when the Worker is deployed (`surfaces.md`). Move it to the site or give the Worker a step in the turn.
8. **Parallel simulation**: at least one Atlas and one editorial publication compiled and signed without any capacity to publish, with the package compared to the site being served.
9. **Production D1**: migration with the list empty, Worker with admission on, then the four Atlas datasets. Other scopes join one by one.
10. **Site switch**, only after 2, 7 and 8: no other route may publish. A push to `main`, an old re-run, another workflow and a direct API call must each be shown to publish nothing. Main branch and workflow files need review without bypass.

The static exports stay an alternative route until step 10: a merge to `main` publishes whatever they wrote. `routes.mjs` warns in review if a workflow gains publishing authority; it does not stop a push, a repository administrator or someone with Cloudflare access.

## Going back

- **D1**: empty `import_guard_scopes`. Every scope works as before, at once and without a deployment, while the history stays. If the Worker check itself fails, set `IMPORT_ADMISSION` off as well.
- **Site**: until the switch, nothing to undo. After it, a signed `rollback` publication of the last good package.
- **Drift**: `watch` compares what is served with what was approved and freezes both routes if nobody was publishing. Restore the approved version, check it, and publish a recovery.
- Never delete reservations, reuse a generation or free a turn because time has passed.
