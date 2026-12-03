# Autonomous Robot integration diagnostic

Implementation: 3 December 2026. Runtime activation and production verification are recorded separately in the delivery register. The USD 1,000 price, original paid orders and all other report services retain their terms.

## Customer lifecycle

The owner fills the private company form, directly or through the Planner case. Submission freezes an immutable request revision and creates an intake job in the same transaction. An AI assessment either asks up to five essential clarification questions in the form or records the report scope and limits. Nothing is charged at this stage. Clarification answers create a new revision; an earlier acceptance cannot apply to it.

The owner must explicitly accept the exact scope hash and revision before opening the existing Stripe Checkout. A signed paid event or server-side Stripe reconciliation remains the only payment confirmation. Jobs enrol only accepted autonomous revisions, never historical or manually approved orders.

A dedicated cron advances persistent, lease-fenced jobs through research, drafting, verification and delivery. A bounded public research request contains only country, sector and allowlisted task tags; private briefs never enter web search. The private drafting and checking calls use the frozen brief and retrieved text. Public sources are fetched with bounded responses, hostname checks, DNS checks and restricted redirects. Blocked pages do not become evidence. Manufacturer claims and research remain labelled as such.

Each named robot alternative must record exact configuration, purchase/quotation URL, developer access and commercial unknowns. Each provider needs a source and an honest description of role and country coverage. Headquarters do not prove service coverage. A shortage of defensible providers is recorded, never filled with inventions. A useful outcome may be preparation, further investigation, another robot class or postponement.

Release validation checks structure, dates, source identifiers, allowed URLs, literal evidence excerpts and price bases. A separate model audit checks material factual support, country/configuration fit and private constraints. Automated economic scenarios with unapproved inputs are refused; the report explains missing inputs instead. The standard economics calculator remains available in the Planner.

The verified release generates the PDF and all Planner records. One existing delivery transaction issues the immutable release, seeds the plan, activates its entitlement, records delivery and creates the notification. Initial action states and stable dependencies are part of the issued baseline. Retries do not create a second release, plan, entitlement or notification. The outbox sends the PDF attachment and private Planner link using a stable provider idempotency key. A temporary email failure leaves the private delivery available and retries the email.

## Configuration and operations

- `REPORT_AUTOMATION_ENABLED=true` enrols new integration diagnostic submissions. It defaults off. `OPENAI_API_KEY` is a server secret already used by the assistant; no browser key or operator identity is created.
- `REPORT_AUTOMATION_MODEL` defaults to the existing `gpt-6.2-sol` model. Every job reserves conservative input/output/tool tokens before a remote call; uncertain failures retain reservations. Current limits: 20 model calls and 2,000,000 reserved tokens per job; 100 intake jobs per service/day and five per account/day. Limits do not grant paid access or alter interactive-assistant quotas.
- Cron `* * * * *` runs diagnostics and the delivery outbox. The existing newsletter retry `*/15 * * * *` remains separate. No import starts from either trigger.
- Apply additive migration 0014 with the reviewed Worker and `REPORT_AUTOMATION_INSTALL_SCHEMA=true` on its dedicated cron while enrolment is disabled. This flag selects only hardcoded CREATE IF NOT EXISTS statements; it accepts no SQL or identifiers and sends no email. Verify the schema before enabling enrolment, then clear the installation flag. An authenticated schema-only route supports the same operation and a boolean dry run. Existing GitHub workflow permissions remain unchanged.
- Leases exclude concurrent processing. Checkpoints survive worker restarts. A corrected execution version resumes interrupted jobs once while retaining all call counts, token reservations, accepted scope and the original deadline. The token ceiling stays unchanged. Bounded exponential backoff retains the original payment and deadline. Errors exposed to customers are sanitized progress states, not provider payloads or private source data.
- A job that cannot pass evidence checks does not deliver an unverified report. Budget exhaustion remains a visible failed generation state; it does not invent a successful delivery, reset the payment deadline or silently call a human reviewer. Infrastructure repair is an operational responsibility, not a bespoke consultation included in each report. No new refund policy is introduced.
- Disabling enrolment also closes new payment for an already automatically assessed request, avoiding payment while generation is unavailable. Existing immutable deliveries stay readable. Re-enable the same release after recovery; do not make replacement orders or fake paid events.

## Publication boundary

The report can cite independently retrieved primary sources even when those sources are absent from the shared catalogue. Private briefs, company identities, tasks and budgets are never published as catalogue enrichment. The Google Sheets master remains the owning catalogue source; this automation does not overwrite catalogue rows or publish a parallel database. Catalogue publication is a distinct workflow and must preserve its existing validation contract.

## Acceptance

Required checks: full backend suite, generated public pages and app parity, isolated payment/ownership/failure/replay tests, real-provider TEST run, PDF rendering, TEST delivery and email receipt, production runtime/bindings/cron verification and post-deployment checks. Production must not be declared complete on a mock-provider test alone. Never make a real production test charge or fabricate a production paid event.

## Verified production activation, 4 December 2026

PR553 installed the combined report, project-intake and supplier-planning source. Implementation commit `90a6f3369309296c48b20224d2162dbb4f029978` passed CI47219339211 and 591 backend tests. The final live Worker version is `7c331055-96f9-4f07-9552-e161ea7861d7`: report enrolment enabled, schema installation disabled, project intake and supplier planning enabled. The immutable delivery close records the live verification.

The final synthetic Stripe TEST order produced a 22-page PDF and 22 native Planner records. The received email attachment matched the issued PDF SHA-256. A live production form was submitted through the UI and assessed by the real model; a fresh document navigation displayed the approved scope and payment option. This live probe created no order or charge. Private briefs, login material and test receipts stay outside the repository.

### Active schedules and safe installation

The account's five-trigger limit was reached during installation. TEST's dedicated report cron already runs the same outbox, so its redundant five-minute outbox trigger was consolidated. Active schedules are:

| Environment | Schedules | Work |
|---|---|---|
| TEST | `*/15 * * * *`, `* * * * *` | Newsletter retry separately; reports and outbox each minute |
| Production | `*/15 * * * *`, `*/5 * * * *`, `* * * * *` | Both original schedules retained; the new report cron also retries outbox |

The prebuilt deployment keeps active runtime settings and explicitly supplies plaintext variables from the ACTIVE version. Inactive preview uploads can change the latest uploaded settings used by `--keep-vars`; those settings must not replace the active snapshot. Secret bindings are preserved by Wrangler's secret-preservation default and compared before activation.

A new cron may take up to 15 minutes to propagate, according to [Cloudflare's Cron Triggers documentation](https://developers.cloudflare.com/workers/configuration/cron-triggers/). During installation, keep enrolment off and wait for `schema_ready:true` before enabling reports. Verify fixed migrations 0015 and 0016 before their flags. In TEST, the minute cron is also the outbox dispatcher: clear the schema-installation flag after verifying the schema so mail retries resume.
