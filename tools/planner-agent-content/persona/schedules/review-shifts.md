---
name: review-shifts
cron: "0 15 * * 5"
timezone: Europe/Madrid
status: proposed
---

# Review comparable pilot shifts

## Trigger and ownership

Suggested cadence is Fridays at 15:00, Europe/Madrid. The agent operator enables this job after a dry run and the case owner chooses its authorised cases and private review destination. A scheduled run reads permitted inputs and prepares a draft.

## Inputs and skills

Authorised aggregate shift records, baseline, agreed thresholds and team feedback.

Load these skills from the package: compare-shifts.

## Prompt for the scheduled run

Read only the approved active case list and fetch the current case revisions. Group by comparable conditions, compute net effort when all relevant roles are covered, check guardrails and elicit missing evidence. Draft an assessment for the team to review. Include case reference, revision, observations with sources, open items and named owners. Compare against the previous review receipt. Deduplicate using job name, case reference, revision and intended run window. If inputs or tools fail, retry transient reads once and record the unresolved failure. Store the receipt in the private workspace. Keep notifications limited to changed or due findings in the configured destination.

## Pause and success conditions

Pause at pilot closure or access revocation. Skip if no review is due. A successful run returns a dated draft or a receipt stating that no review action is due.
