# Integrator selection: operating instructions

Version 0.1.0, reviewed 2026-12-14. Process owner: Javier Martín. Mode: manual and supervised. Publication inside Planner was subsequently authorised in the bounded [release scope](release-2026-12-14.md). Package review or a published frontend does not accept a real pilot. See [requirements](01-requirements.md), [checklist](02-checklist.md), [diagrams](04-diagrams.md) and [decision records](records.md).

## Purpose and activation

Help a buyer prepare comparable supplier enquiries, reject a route with reasons or abstain when evidence is insufficient. Start from Integrators, beside “Choose an integrator”, or from an accessible Planner case's Options tab. There is no conversational model, schedule, background agent or supplier communication. The buyer makes the procurement decision.

Enter the task, country or recorded territory, handled load and environment. Load and environment can be unknown. Spain and España resolve to the same territory. An optional exact platform restricts the proposal. Optionally limit it to the existing directory comparison selection. A broad packing tag does not establish palletising. This MVP recognises a bounded task vocabulary; it does not interpret arbitrary natural-language operating requirements or automatically read a case's task description. Copy only the relevant non-sensitive requirements from the existing case.

The fictional Spanish warehouse button only fills an example brief. It is not a customer, a validated palletising configuration or proof that a provider fits a 12 kg load.

## Selection procedure and output

1. Read the dated public Integrators atlas and structured project evidence. The browser does not call a model or read the master, private Deployments or another user's case.
2. Require a recorded integration role, relevant task offer or physical activity, stated service territory and, when requested, the exact recorded platform. Headquarters, project location and manufacturer identity cannot supply these facts. A plan, announcement or simulation alone does not qualify as task activity.
3. Keep offers, demonstrations, trials, pilots and deployments in their recorded phases. A deployment label is not an accepted production metric. Author attribution is displayed only as recorded; an unclassified project source is not promoted to customer corroboration.
4. Return zero to three names alphabetically. No quality score or paid ranking is calculated. With more than three eligible names, disclose the cap and allow directory-based comparison of others. Each attribute has sources and a review date or an explicit unknown. Publication date is unknown unless separately recorded; a project date is not a publication date.
5. Show task/platform, territory, integration scope, maintenance, response, load/environment gaps, projects, limits, exclusions and exactly three verification questions. A stated territory or maintenance offering does not establish local staffing or an SLA. Load, reach, cadence, guarding and environmental suitability require configuration-specific evidence. Palletising also presents the dedicated cell/cobot route, without a validated winner.

If the catalogue cannot support a candidate, return an abstention and the missing evidence needed for the next step. Do not relax the rules to fill three slots. Proposed ANIMA companies are not inputs until separately reviewed and published through the catalogue's authorised process.

## Original-page review and conflict handling

Open the cited originals and check the exact configuration, task, territory, support, date, author and phase. The selector only checks its catalogue snapshots automatically. It does not claim that linked pages have just been reread or are available. Record a dated buyer-entered check and a reason if useful; it remains a buyer statement, not independent verification. Changed, replaced, unavailable or contradictory checks exclude the affected provider. A consistent check neither upgrades attribution nor accepts performance.

Reopening a saved/downloaded proposal recomputes against current published snapshots and compares SHA-256 fingerprints of the knowledge, provider and related project records. Changed or removed evidence requires a fresh review. The previous case options remain unchanged. A change to an original page outside the published snapshot can only be caught by the separate original-page review in this MVP. Report the discrepancy to the catalogue maintainer; this tool cannot alter the catalogue.

## Saving, interruption and reopening

The public proposal stays in memory. “Continue in Planner” transfers it through this browser's session storage after the buyer clicks. Choose an existing case or use the ordinary new-case form. A transfer does not save options or buy/activate Planner. Existing account, ownership, subscription/entitlement, archive status and draft-writing feature checks still apply.

Review the proposal in Options and explicitly tick the saving confirmation. Only then is one native review option plus up to three native provider candidate options sent to the existing Planner intake transaction. The review retains the brief, rule version, knowledge hashes, questions, source-check notes and a bounded exclusion summary; provider options retain their attribute evidence and cited sources. Download preserves all exclusions. No supplier decision, acceptance, cost or task status is set by saving.

The native revision and operation ledger enforce concurrency and request identity. A confirmed pending request is held in local browser storage until acknowledged or reconciled; it includes the proposal and case ID, never credentials. After interrupted acknowledgement, reload the case first. If the saved signature exists, it is recognised without another write. Otherwise retry the same pending request in the same authorised session. An operation is bound to the original credential; a fresh session must reread the saved case rather than silently reuse a different actor's operation. A conflict requires reload and review, not an automatic new operation. A pending request for a different proposal blocks submission until reconciled.

Use “Reopen and check current evidence” on a saved proposal in another session. Native account-owned case items supply continuity; the browser transfer is not the case store. Inaccessible cases expose neither the selector nor a private draft. Unavailable/corrupt saved metadata is not accepted as a fresh catalogue fact. Unsupported imported versions are rejected. Native field or body limits fail visibly instead of silently truncating evidence.

## Components, data and effective controls

| Component | State and authority |
|---|---|
| `assets/integrator-selection-core.js` | Versioned deterministic rules and portable proposal contract |
| `data/integrators/atlas.json`, `evidence.json` | Existing public dated knowledge; read only |
| Shared selector UI and directory comparison | Manual inputs and review; DOM text rendering, safe links, bounded JSON imports |
| Native Planner case items | Private durable proposals; existing ownership and entitlement enforcement |
| Native intake operation ledger | Revision checks, atomic writes and credential-bound duplicate protection |
| Browser session/pending storage | Temporary handoff and confirmed retry body; buyer may clear it after reconciliation |
| Decision/evaluation records | Versioned fictional package evidence; real case evidence stays in private Planner or approved private register |

Do not enter personal data, customer documents, credentials or sensitive site information in this prototype. Do not put private downloads in Git, public URLs, analytics or screenshots. Normal case retention/access and user deletion controls remain authoritative; a live retention policy and legal review are not certified by these tests. No new telemetry, account permissions, key grants, database schema, external installation or production flag is introduced.

Effective limits: at most three candidates, at most three directory-selected providers, at most 1,000 catalogue providers, bounded source notes and 250 kB imports, native field/body limits, existing API access and rate controls. Zero model calls per run; human source review, hosting, maintenance and full business cost are not measured. No spend or time-saving claim follows from a zero model bill.

## Failure, supervision and stop

Catalogue failure: preserve/download an existing draft and use directory/worksheet manually. Missing coverage, exact task evidence or source contradiction: abstain or exclude with a reason. Permission failure: sign in with the authorised account and check the case/entitlement; do not grant rights automatically. Revision conflict or uncertain save: reread the native case before retrying. Oversized evidence: download, narrow the comparison and review again. Never drop sources silently.

Stop a pending review by leaving the tool before confirmation; no server write is initiated. After confirmation, closing the page cannot cancel a request already committed. Reread the case and preserve the existing record. There are no scheduled triggers to disable. For a critical access/evidence/duplicate failure, stop using the selector, retain the dated evidence privately, return to directory/worksheet and native case editing, and ask the maintainer to review a proposed fix. Rollback reverts the UI/rules commit; it does not delete already saved case history or downgrade account controls.

## Launch and maintenance

G3 requires an authorised installer to test the real identity, allowed destinations, current feature flag, entitlement, local storage restrictions and native case read/write in the actual environment. These are pending. G4 requires owner-agreed acceptance criteria and an authorised real parallel sample before acting on results. No manual work is retired by this draft.

Proposed owner: Javier, until a maintainer and substitute are appointed. During a real pilot, review every proposal and source gap; record unique cases, omissions, errors, retries, human minutes and full cost privately. Stop on any critical failure; investigate any unexplained omission or stale source before relying on its result. At each catalogue/rule change, rerun affected regression and continuity checks and refresh fingerprints. A monthly operating review is proposed, not scheduled or activated. Reduced supervision, model use, automatic contact or broader autonomy requires a separate explicit decision.
