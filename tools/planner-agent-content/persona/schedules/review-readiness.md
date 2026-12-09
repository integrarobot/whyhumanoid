---
name: review-readiness
cron: "0 9 * * 1"
timezone: Europe/Madrid
status: proposed
---

# Review coverage and team actions

## Trigger and ownership

Suggested cadence is Mondays at 09:00, Europe/Madrid. The agent operator enables this job after a dry run and the case owner chooses its authorised cases and private review destination. A scheduled run reads permitted inputs and prepares a draft.

## Inputs and skills

Authorised active cases, affected shifts, fallback matrix, training evidence and action owners.

Load these skills from the package: plan-supervision, organise-shift, train-roles.

## Prompt for the scheduled run

Read only the approved active case list and fetch the current case revisions. Flag missing backup, unresolved handoffs, missing training evidence or a protected work window without an owner. Prepare a private summary of changed or overdue issues for the process owner. Include case reference, revision, observations with sources, open items and named owners. Compare against the previous review receipt. Deduplicate using job name, case reference, revision and intended run window. If inputs or tools fail, retry transient reads once and record the unresolved failure. Store the receipt in the private workspace. Keep notifications limited to changed or due findings in the configured destination.

## Pause and success conditions

Pause for archived or suspended cases, revoked access or no approved destination. A successful run returns a dated draft or a receipt stating that no review action is due.
