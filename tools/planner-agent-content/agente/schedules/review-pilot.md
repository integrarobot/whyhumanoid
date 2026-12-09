---
name: review-pilot
cron: "0 15 * * 5"
timezone: Europe/Madrid
status: proposed
---

# Review pilot evidence and outcomes

## Trigger and ownership

Suggested cadence is Fridays at 15:00, Europe/Madrid. The agent operator enables this job after a dry run and the case owner chooses its authorised cases and private review destination. A scheduled run reads permitted inputs and prepares a draft.

## Inputs and skills

Active pilots with due reviews and authorised records from the current revision.

Load these skills from the package: evaluate-pilot, coordinate-reviews.

## Prompt for the scheduled run

Read only the approved active case list and fetch the current case revisions. Review comparable observations, criteria, denominators and unresolved approvals. Draft the decision brief for the pilot lead. Where data is missing, record the missing evidence and a responsible role. Include case reference, revision, observations with sources, open items and named owners. Compare against the previous review receipt. Deduplicate using job name, case reference, revision and intended run window. If inputs or tools fail, retry transient reads once and record the unresolved failure. Store the receipt in the private workspace. Keep notifications limited to changed or due findings in the configured destination.

## Pause and success conditions

Pause when the pilot ends or access is revoked. Skip cases without a due review. A successful run returns a dated draft or a receipt stating that no review action is due.
