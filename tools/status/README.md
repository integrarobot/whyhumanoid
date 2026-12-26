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
A missing UTC day, unavailable build at T−24h, or different revision at that boundary suppresses
changes. Keep historical Git objects. Review a metric contract change as a new baseline.

Read-only Actions produces a summary and public-status artifact, never pushes. Cache is a
continuity aid, not permanent storage. If evicted, restore the latest successful validated
artifact before the next run or retain gaps. Never merge an older history over a newer cut.
For the authorized release operator on a clean branch, select a successful main run,
check its workflow, SHA, cut, overlap and public-only fields, then:
    gh run download RUN_ID -n public-status -D /tmp/wh-public-status-RUN_ID
    PYTHONPATH=tools/status python3 -c 'from capture import *; p=Path("status/history.json"); a=json.loads(p.read_text()); b=validate(json.loads(Path("/tmp/wh-public-status-RUN_ID/history.json").read_text()),a["metrics"]); require(b["days"][-1]["utc"]>a["days"][-1]["utc"] and b["days"][:len(a["days"])-1]==a["days"][:-1] and any(r["utc"][:10]==a["days"][-1]["utc"][:10] for r in b["days"]),"reconcile history"); publish(p,b)'
    git diff -- status/history.json
Include only the reviewed history in the normal publication PR. If runs fail keep the previous
published file and inspect Actions. A 36-hour warning is independent of Actions availability.
Pages from main will not update automatically from an artifact. For unattended delivery,
the existing authorized publication operator must ingest this file in its daily PR cycle.
No unreviewed alternate origin, new token, branch bypass, or automatic merge is provisioned.
