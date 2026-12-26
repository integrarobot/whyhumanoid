# Catalogue status — independent Pages PR

Use a clean branch from current main, git apply --check status.patch then git apply status.patch.
Run python3 -m unittest discover -s tools/status, actionlint .github/workflows/catalogue-status.yml,
node --test tools/test-csp.mjs, node tools/check-csp.mjs and python3 tools/status/browser.py
(Playwright with Chromium at /usr/bin/chromium). Check site-wide CI, independent review and
publication queue before merging. Verify the deployed /status/ and /status/history.json on mobile
and desktop. The workflow starts only after merge. Confirm Pages emits the named workflow_run
event, otherwise scheduled and manual runs remain. There is no dependency on workbook import.

Daily at 23:47 UTC and after successful main Pages runs, compare the public Pages build SHA
and exact served bytes of sources.txt. Clock is actual cut, not scheduled time. With a full
checkout, python3 tools/status/capture.py also runs manually. Only two read-only public HTTP
preview checks. No MCP claims, credentials, visitor history, private sheets or D1 scans.
Current coverage is the public inventory in history.json, not every site field. Counts for
roles use the deployments projection. Four count-only sources have no membership comparison.
Stable IDs compare membership and public row hashes, including metadata except positional keys.
A changed ID appears as removal plus addition. Changes reversed between cuts cannot be seen.
Public URLs measure membership only. Same-day retries with identical SHA/API keep the cut.
Changes compare with the revision Pages was serving at T−24h, from its own build record and Git.
No build at that time, or a revision with another metric contract, suppresses changes; totals of
earlier days are never backfilled. Keep historical Git objects. Review a metric contract change as a new baseline.

Read-only Actions produces a summary and public-status artifact, never pushes. Cache is a
continuity aid, not permanent storage. If evicted, restore the latest successful validated
artifact before the next run or retain gaps. Never merge an older history over a newer cut.
For the authorized release operator on a clean branch from current main, with the last successful run:
    python3 tools/status/ingest.py RUN_ID
    git diff --stat
It trusts nothing in the log: it checks the run, its job and the time of the cut with GitHub, measures totals
and changes again from the revisions Pages was serving, and reads the public API again. Any difference stops it.
An existing cut without changes can be completed for the same instant, never duplicated or emptied.
Include only the reviewed history in the normal publication PR. If runs fail keep the previous
published file and inspect Actions. A 36-hour warning is independent of Actions availability.
Pages from main will not update automatically from an artifact. For unattended delivery,
the existing authorized publication operator must ingest this file in its daily PR cycle.
No unreviewed alternate origin, new token, branch bypass, or automatic merge is provisioned.
