# Synthetic trial with a Durable Object and R2: design only

**Nothing here has been created or called.** It needs its own authorisation. Purpose: find out whether this destination refuses, in the real service, what GitHub Pages cannot refuse.

## Minimal pieces

| Piece | Holds | Never holds |
|---|---|---|
| Worker `wh-publication-trial`, on a `workers.dev` address | Serves the version the pointer names; one operator route with its own token | Production data, custom domain, access to the real D1 |
| One Durable Object, SQLite storage | Turn, steps, held state and pointer of `coordinator.mjs`, `pages-admission.mjs` and `sites.mjs` | The archive or its files |
| One private R2 bucket | `blob/<sha256>` and `manifest/<sha256>.json`, never overwritten | Anything not synthetic |

- **Turn and pointer live in the same object**, so checking the signature, the expected previous version and the generation, and moving the pointer, is one synchronous transaction.
- **Upload first, admit after.** Files are written with a create-only condition, then read back and hashed. A half upload is invisible because no pointer names it.
- **Each request reads the pointer from the object**, then the manifest and the file from R2. Files and manifests never change, so they can be cached by hash; the pointer is not cached. One page can still load its parts across a change: file names in the manifest do not prevent it.
- The adapter must translate `transaction` to `transactionSync`: raw `BEGIN` is not accepted there. That, and Node's `timingSafeEqual` and `Buffer`, are the only expected code changes.

Site: 20 invented files, 12 versions. No real page, name or key.

## Steps and PASS

1. `exclusionProblems` against the real service: zero problems.
2. Two simultaneous promotions over the same base, 50 times: always one winner.
3. Stop the operator process after each write: upload, admission, promotion, observation, settle. A new process finishes each one by looking.
4. Discard the answer of a promotion that did happen: recovered without repeating it.
5. Fence a generation and send it later: refused.
6. Roll back with a new generation: the earlier bytes, exactly.
7. Poll from at least two locations during ten changes: only whole versions, and never the old one again after the new one has been seen in that location.
8. Delete everything and list it to confirm it is gone.

One failure ends the trial as FAIL. PASS would lift only requirement 2 of the README. It would not authorise real data, D1, a domain or a switch.

**Not covered:** D1. Whether its triggers accept `json_each` and whether an abort undoes the whole batch still has to be tried in D1 TEST (requirement 4).

## Limits that shape the design

| Fact | Consequence |
|---|---|
| Worker memory is 128 MB ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/)); the real archive is 828 MB | One file at a time, never the archive |
| A row or value in the object has a maximum, 2 MB in the copy read ([Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits/)); another search result said 8 MB | Design under 2 MB. The real manifest is 0.89 MB, and goes to R2 |
| One object handles about 500 to 1,000 simple requests a second, a guide and not a promise ([Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits/)) | Enough for the trial. For the real site it is a ceiling and one single point of failure: measure first |
| R2 reads see the latest write ([R2 consistency](https://developers.cloudflare.com/r2/reference/consistency/)) and a failed condition returns `null` without storing ([R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/)) | Create-only objects are possible |
| Free plan: 10 ms of processor per request ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/)) | Fine for 20 files. Hashing the largest real file, 19 MB, needs measuring |

## Cost

```
node ops/publication/estimate.mjs
```

**Trial: 0 USD of expected use.** About 2,000 requests in one day, 252 R2 writes and 10 MB: under 5% of each free daily allowance. The free plan stops at its limits; a paid plan would charge the excess. R2 may ask for a payment method when first enabled: not verified. Which plan the account has is not known from here.

**Real site, orientation only.** Paid plan, 60 publications a month with 2,000 changed files each, 25 GB kept, no cache, 5 ms of processor and 20 ms of object time per request:

| Requests a month | USD a month |
|---|---|
| 100,000 | 5.22 |
| 1 million | 5.23 |
| 10 million | 7.02 |

The first 5 USD are the minimum of the plan, which may already be paid. Requests, publications, time per request and history kept are assumptions; real traffic was not read. Of the last 25 merges, the largest changed 1,591 published files. Taxes and other uses of the same account are not included.

Rates: [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/), [R2](https://developers.cloudflare.com/r2/pricing/). Read through search results on 25 December 2026, not on the pages themselves: confirm them on the day of the authorisation.

## What the authorisation would have to say

- Create, use for one day and delete exactly one Worker, one Durable Object class and one R2 bucket with the names above.
- A token limited to those resources and to that day. It is created by Javier and never written in Git or a log.
- Spending limit: 0 USD beyond the free allowance. Stop if the console asks for a paid plan.
- No domain, no D1, no real data, no change in GitHub.
