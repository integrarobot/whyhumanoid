# Integrator evidence review

Status: implemented on 7 December 2026 at Javier's request (apply the published decision method to every catalogue provider, leaving unknown anything not demonstrated). Publication follows the normal PR, independent Codex review, CI and Pages process; the release receipt is recorded in the delivery register, not here.

## What it is

A catalogue source review: the eight criteria of `data/integrators/decision-framework.json` applied to all providers in Integrators (66 on 7 December 2026, including the adjacent, exception, unconfirmed, OEM and specialist records, labelled as such). It is not a customer worksheet. Task, site, mandatory gates and suitability are not assessed. There are no scores, rankings, winners or "met" states, and no private worksheet answers are published or seeded.

## Source of truth

- `tools/integrator-decision-review.json`: the reviewed interpretation. For each provider and criterion it cites immutable provider, capability (`cap_`) and project (`proj_`) ids with exact literal excerpts from the existing public corpus (`data/preview/integrators.json`, the 26 catalogue cells; `data/integrators/evidence.json`, Integrator Capabilities and Integrator Projects). It adds no facts and is not a second supplier catalogue. Notes in `nota_interna` (Spanish) are not published.
- `data/integrators/decision-assessments.json`: the deterministic public export (`node --no-warnings tools/integrator-assessments.mjs`). Alphabetical by provider; each record has coverage, summary, addressed sub-criteria (basis `reported` or `stated`), unresolved sub-criteria with reasons, a buyer question and the cited evidence with attribution, claim kind, record check date, record dates and source links.
- No new native tab: the review is derived interpretation of master facts. A fresh original fact goes to Codex for canonical enrichment of the master first, then the review cites it after the normal export.

## Semantics

- Sub-criteria: each criterion's "evidence" text split into fixed items (`SUBCRITERIA` in the tool). Every sub-criterion is either addressed (with cited evidence) or unresolved (with a provider-specific reason). At least one always stays unresolved: a catalogue review never establishes a criterion.
- Coverage is derived from the cited claims and checked: `limited` (some attributed reported activity, result or agreement), `stated_only` (only offers, plans, targets or descriptions), `unknown` (nothing that addresses the criterion; catalogue boundaries such as "Not established" may be cited). Coverage is not supplier quality and must never be used to rank.
- Claim kinds: `reported_result`, `reported_activity`, `agreement` (a commitment, not performance), `offer`, `plan_or_target` (never an achieved result), `description`, `boundary`.
- Attribution is relative to the assessed provider: this provider, customer, other project party, joint statement, third party (never independent verification) or the catalogue reading (boundaries only). A PIA-authored case is provider-reported for PIA and other-party for AGIBOT.
- Excerpts are exact text of the catalogue's curated records, not verbatim quotes of the original web pages; the page and JSON say so. Source-check dates are those on each cited record (five capability records added on 7 December 2026 carry that date because Codex re-opened their original pages). Reviewing the catalogue on the review date does not imply a fresh check of every original page.
- Absence is always bounded to the reviewed records: write "not established in the reviewed records" or "not reported", never that something does not exist. Offers, plans, targets and agreements stay as such, and operator or data responsibilities stay separate from software ownership or hardware title.
- Team experience counts physical deployment or process experience even when it is not humanoid work, attributed and bounded (for example, a provider-described cobot or service-robot track record); humanoid delivery and the supplier's role stay separate unknowns.

## Checks

`tools/integrator-assessments.mjs --check` (CI and `tools/check-public.mjs`) fails on: a missing or extra provider; a missing criterion or sub-criterion placed zero or several times; an excerpt not literally present in the cited field; a capability or project of another provider; a record not in `considered`; a provider whose source records changed since review (SHA-256 fingerprint of its catalogue row, capabilities and projects: stale until re-read); a new capability or project not considered; coverage inconsistent with the cited claims; a boundary used as evidence or attributed to anyone but the catalogue; cited records checked after the cut-off; score, rank, grade, winner and similar keys; repeated summaries; URLs, markup or long dashes in review text; and an export that differs from the build or breaks the strict public schema (exact keys, https sources without credentials, alphabetical order).

```sh
node --no-warnings tools/integrator-assessments.mjs --check
node --no-warnings --test tools/test-integrator-assessments.mjs
node tools/build-pages.mjs && node tools/verify-integrator-assessments.mjs [--base https://whyhumanoid.com]
node --no-warnings tools/integrator-assessments.mjs --fingerprints [ids…]   # after re-reading a changed provider
```

When Codex changes a provider's master records, the check fails for that provider until it is re-read: update its citations, unknowns and fingerprint together, never the fingerprint alone.

## Access and scope

Static public page `/integrators/evidence-review/`, linked from the decision method and from each supplier's profile, and static JSON at `/data/integrators/decision-assessments.json`, described in `llms.txt` and the agent guide. No API endpoint, MCP tool, Worker deployment, D1 change, master import, price or access change: the existing static download and agent discovery serve agents. The private worksheet, its core rules and the shortlist tool are unchanged. No supplier outreach.
