---
name: review-gaps
cron: "0 9 * * 1-5"
timezone: Europe/Madrid
status: proposed
---

# Review evidence and pilot readiness

## Trigger and ownership

Suggested cadence is Weekdays at 09:00, Europe/Madrid. The agent operator enables this job after a dry run and the case owner chooses its authorised cases and private review destination. A scheduled run reads permitted inputs and prepares a draft.

## Inputs and skills

Approved active cases and their evidence registers, review dates and prior review receipts.

Load these skills from the package: ground-evidence, design-pilot.

## Prompt for the scheduled run

Read only the approved active case list and fetch the current case revisions. Group new gaps by decision and owner. Flag changed or stale evidence, expired assumptions and uncovered stop criteria. Prepare a private summary only when a gap changes or becomes due. Include case reference, revision, observations with sources, open items and named owners. Compare against the previous review receipt. Deduplicate using job name, case reference, revision and intended run window. If inputs or tools fail, retry transient reads once and record the unresolved failure. Store the receipt in the private workspace. Keep notifications limited to changed or due findings in the configured destination.

## Pause and success conditions

Pause for archived cases, suspended pilots, revoked access or no approved destination. A successful run returns a dated draft or a receipt stating that no review action is due.
